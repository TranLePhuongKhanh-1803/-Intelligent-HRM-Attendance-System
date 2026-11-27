import os
os.environ["TF_USE_LEGACY_KERAS"] = "1"

from fastapi import FastAPI, HTTPException
from contextlib import asynccontextmanager
from pydantic import BaseModel
from deepface import DeepFace
from deepface.modules import modeling
import base64
import cv2
import numpy as np
import time

import inspect
import threading

_inference_lock = threading.Lock()
_SUPPORTS_ANTISPOOF_ARG = "anti_spoofing" in inspect.signature(DeepFace.extract_faces).parameters

@asynccontextmanager
async def lifespan(app: FastAPI):
    t_warm_start = time.perf_counter()
    print("[DeepFace Startup] Pre-warming models (mtcnn, Facenet512, Emotion)...")
    try:
        modeling.build_model(task="face_detector", model_name="mtcnn")
        if _SUPPORTS_ANTISPOOF_ARG:
            try:
                modeling.build_model(task="spoofing", model_name="Fasnet")
            except Exception:
                pass
        modeling.build_model(task="facial_recognition", model_name="Facenet512")
        modeling.build_model(task="facial_attribute", model_name="Emotion")
        # Dummy inference to initialize TensorFlow computation graph
        dummy_face = np.zeros((160, 160, 3), dtype=np.uint8)
        DeepFace.represent(img_path=dummy_face, model_name="Facenet512", enforce_detection=False, detector_backend="skip")
        t_warm_ms = (time.perf_counter() - t_warm_start) * 1000
        print(f"[DeepFace Startup] All models pre-warmed and ready in {t_warm_ms:.1f} ms")
    except Exception as warm_err:
        print(f"[DeepFace Startup] Warning during warmup: {warm_err}")
    yield

app = FastAPI(title="DeepFace Microservice", lifespan=lifespan)

class RepresentRequest(BaseModel):
    image_base64: str
    analyze: bool = False

def base64_to_cv2(base64_string):
    # Remove prefix data:image/jpeg;base64, etc if present
    if "," in base64_string:
        base64_string = base64_string.split(",")[1]
    
    img_bytes = base64.b64decode(base64_string)
    np_arr = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    return img

def extract_and_verify_face(img):
    """
    Extract a single face with version-compatible anti-spoofing (supports both DeepFace 0.0.86 and 0.0.93+).
    """
    t_detect_start = time.perf_counter()
    faces = None

    if _SUPPORTS_ANTISPOOF_ARG:
        try:
            faces = DeepFace.extract_faces(
                img_path=img,
                detector_backend="mtcnn",
                enforce_detection=True,
                align=True,
                anti_spoofing=True,
            )
        except (ValueError, TypeError) as e:
            error_msg = str(e)
            if "unexpected keyword" in error_msg.lower() or "install" in error_msg.lower():
                print(f"[AntiSpoofing] Falling back to standard extract_faces: {error_msg}")
                faces = None
            elif "spoof" in error_msg.lower() or "fake" in error_msg.lower():
                print(f"[AntiSpoofing] REJECTED: {error_msg}")
                raise HTTPException(
                    status_code=403,
                    detail="Phát hiện gian lận! Hệ thống phát hiện bạn đang dùng ảnh hoặc màn hình. Vui lòng dùng khuôn mặt thật trước camera."
                )
            else:
                raise

    if faces is None:
        faces = DeepFace.extract_faces(
            img_path=img,
            detector_backend="mtcnn",
            enforce_detection=True,
            align=True,
        )

    t_detect_ms = (time.perf_counter() - t_detect_start) * 1000

    if len(faces) == 0:
        raise HTTPException(status_code=404, detail="Không phát hiện được khuôn mặt.")

    if len(faces) > 1:
        raise HTTPException(status_code=400, detail="Phát hiện nhiều hơn một khuôn mặt. Vui lòng chỉ để một người trong khung hình.")

    face_obj = faces[0]

    # Check face size & boundary context (prevent holding a phone right up against the lens to hide phone bezels)
    img_h, img_w = img.shape[:2]
    facial_area = face_obj.get("facial_area", {})
    face_x = facial_area.get("x", 0)
    face_y = facial_area.get("y", 0)
    face_width = facial_area.get("w", 0)
    face_height = facial_area.get("h", 0)

    face_width_ratio = face_width / max(1, img_w)
    face_height_ratio = face_height / max(1, img_h)
    touches_edge = (
        face_x <= 6 or
        face_y <= 6 or
        (face_x + face_width) >= (img_w - 6) or
        (face_y + face_height) >= (img_h - 6)
    )

    # Check anti-spoofing result if returned by DeepFace >= 0.0.91
    is_real = face_obj.get("is_real")
    raw_score = face_obj.get("antispoof_score")
    ANTISPOOF_STRICT_THRESHOLD = 0.85

    if is_real is not None and raw_score is not None:
        antispoof_score = float(raw_score)
        print(
            f"[AntiSpoofing] is_real={is_real}, score={antispoof_score:.4f} (min={ANTISPOOF_STRICT_THRESHOLD}) | "
            f"ratio={face_width_ratio:.2f}x{face_height_ratio:.2f} | MTCNN+MiniFASNet={t_detect_ms:.1f}ms"
        )
        if is_real is False or antispoof_score < ANTISPOOF_STRICT_THRESHOLD:
            raise HTTPException(
                status_code=403,
                detail="Phát hiện gian lận! Hệ thống phát hiện bạn đang dùng ảnh hoặc màn hình điện thoại. Vui lòng dùng khuôn mặt thật trước camera."
            )
    else:
        antispoof_score = float(face_obj.get("confidence", 0.99) or 0.99)
        print(
            f"[FaceDetection 0.0.86] confidence={antispoof_score:.4f} | "
            f"ratio={face_width_ratio:.2f}x{face_height_ratio:.2f} | MTCNN={t_detect_ms:.1f}ms"
        )

    # Prevent holding a phone screen right up against the camera lens
    if face_width_ratio > 0.65 or face_height_ratio > 0.78 or (touches_edge and antispoof_score < 0.94):
        raise HTTPException(
            status_code=403,
            detail="Khuôn mặt hoặc thiết bị để quá sát camera (mất vùng kiểm tra chống giả mạo). Vui lòng giữ khoảng cách 35-60cm trước camera."
        )

    if face_width < 80 or face_height < 80:
        raise HTTPException(status_code=400, detail="Khuôn mặt quá nhỏ hoặc quá xa camera. Vui lòng tiến gần hơn.")

    face_tensor = face_obj["face"]
    # DeepFace 0.0.86 returns normalized tensor; keep compatibility with both 3D and 4D outputs.
    if isinstance(face_tensor, np.ndarray) and face_tensor.ndim == 4:
        face_tensor = face_tensor[0]
    face_bgr = np.clip(face_tensor * 255, 0, 255).astype("uint8")

    return face_bgr, t_detect_ms, float(antispoof_score or 0.0)

@app.post("/represent")
def represent(request: RepresentRequest):
    t_req_start = time.perf_counter()
    try:
        if not request.image_base64:
            raise HTTPException(status_code=400, detail="Missing image_base64 parameter")

        # Stage 7: Decode image
        t_decode_start = time.perf_counter()
        img = base64_to_cv2(request.image_base64)
        t_decode_ms = (time.perf_counter() - t_decode_start) * 1000
        if img is None:
            raise HTTPException(status_code=400, detail="Invalid base64 image")

        # Stage 6 & 8: Thread-safe inference lock for TensorFlow/MTCNN/MiniFASNet/Facenet512
        with _inference_lock:
            face_bgr, t_detect_ms, antispoof_score = extract_and_verify_face(img)

            # Stage 8b: Facenet512 embedding generation
            t_rep_start = time.perf_counter()
            objs = DeepFace.represent(
                img_path=face_bgr,
                model_name="Facenet512", 
                enforce_detection=True,
                detector_backend="skip"
            )
            t_rep_ms = (time.perf_counter() - t_rep_start) * 1000
            
            # DeepFace represent returns a list of dictionaries. We only take the first detected face.
            if len(objs) > 0:
                embedding = objs[0]["embedding"]
                result = {
                    "embedding": embedding,
                    "antispoof_score": round(antispoof_score, 4)
                }
                t_ana_ms = 0.0
                
                if request.analyze:
                    t_ana_start = time.perf_counter()
                    try:
                        # Analyze emotions only (to speed up check-in)
                        ana_objs = DeepFace.analyze(
                            img_path=face_bgr,
                            actions=['emotion'], 
                            enforce_detection=True,
                            detector_backend="skip",
                            silent=True
                        )
                        if len(ana_objs) > 0:
                            ana = ana_objs[0]
                            dom_emotion = ana.get("dominant_emotion")
                            result["emotion"] = dom_emotion
                            result["age"] = ana.get("age")
                            
                            emotion_dict = ana.get("emotion", {})
                            if isinstance(emotion_dict, dict) and emotion_dict:
                                cleaned_scores = {k: round(float(v), 1) for k, v in emotion_dict.items()}
                                result["emotion_scores"] = cleaned_scores
                                if dom_emotion in cleaned_scores:
                                    result["emotion_confidence"] = cleaned_scores[dom_emotion]
                            
                            # Handle gender which can be a dict or string
                            gender_obj = ana.get("gender", {})
                            if isinstance(gender_obj, dict):
                                result["gender"] = max(gender_obj, key=gender_obj.get) if gender_obj else ana.get("dominant_gender")
                            else:
                                result["gender"] = gender_obj
                    except Exception as ana_err:
                        print("Analyze error:", ana_err)
                        pass # ignore if analyze fails, return embedding anyway
                    t_ana_ms = (time.perf_counter() - t_ana_start) * 1000

                t_total_ms = (time.perf_counter() - t_req_start) * 1000
                result["timings"] = {
                    "decode_ms": round(t_decode_ms, 2),
                    "mtcnn_antispoof_ms": round(t_detect_ms, 2),
                    "facenet512_ms": round(t_rep_ms, 2),
                    "emotion_analyze_ms": round(t_ana_ms, 2),
                    "fastapi_total_ms": round(t_total_ms, 2),
                    "input_shape": list(img.shape[:2])
                }
                print(
                    f"[DeepFace Timing] input={img.shape[1]}x{img.shape[0]} | "
                    f"decode={t_decode_ms:.1f}ms | mtcnn+fasnet={t_detect_ms:.1f}ms | "
                    f"facenet512={t_rep_ms:.1f}ms | analyze={t_ana_ms:.1f}ms | total={t_total_ms:.1f}ms"
                )
                return result
            else:
                raise HTTPException(status_code=404, detail="No face detected")
            
    except HTTPException:
        raise
    except ValueError as e:
        error_msg = str(e)
        if "spoof" in error_msg.lower() or "fake" in error_msg.lower():
            raise HTTPException(status_code=403, detail="Phát hiện gian lận! Vui lòng dùng khuôn mặt thật trước camera.")
        raise HTTPException(status_code=404, detail=f"Không phát hiện được khuôn mặt hợp lệ: {error_msg}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    # Start on port 8000
    uvicorn.run(app, host="0.0.0.0", port=8000)
