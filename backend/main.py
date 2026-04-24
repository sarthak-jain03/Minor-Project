"""
FastAPI backend for Packet Loss Recovery using MAT model.
Provides endpoints for image upload, mask application, and MAT inference.
Serves pre-computed notebook results and handles live processing.
"""
import io
import os
import json
import base64
import traceback
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image

from masks import get_mask, create_central_block_mask, create_random_blocks_mask, create_horizontal_stripes_mask
from model import run_inpainting, check_device
from metrics import compute_psnr, compute_ssim, compute_lpips

STATIC_DIR = Path(__file__).parent / "static"
NOTEBOOK_DIR = STATIC_DIR / "notebook"

app = FastAPI(
    title="Packet Loss Recovery API",
    description="MAT-based image reconstruction for simulated UDP packet loss",
    version="1.0.0",
)

# CORS — allow frontend to communicate
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files directory
if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def pil_to_base64(img: Image.Image, fmt="PNG") -> str:
    """Convert PIL Image to base64 data URL."""
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    buf.seek(0)
    b64 = base64.b64encode(buf.read()).decode("utf-8")
    return f"data:image/{fmt.lower()};base64,{b64}"


def base64_to_pil(data_url: str) -> Image.Image:
    """Convert base64 data URL to PIL Image."""
    # Strip the data:image/...;base64, prefix
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    img_bytes = base64.b64decode(data_url)
    return Image.open(io.BytesIO(img_bytes))


@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    device, device_name = check_device()
    return {
        "status": "ok",
        "device": device,
        "device_name": device_name,
    }


@app.get("/api/notebook-results")
async def get_notebook_results():
    """
    Serve pre-computed results from the Colab notebook.
    Returns the actual MAT model output images and computed metrics.
    """
    results_path = NOTEBOOK_DIR / "results.json"

    if not results_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Notebook results not found. Run notebook_results.py first."
        )

    with open(results_path, "r") as f:
        results = json.load(f)

    # Convert each image to base64 for frontend consumption
    images_b64 = {}
    for key, filename in results.get("images", {}).items():
        img_path = NOTEBOOK_DIR / filename
        if img_path.exists():
            img = Image.open(img_path).convert("RGB")
            images_b64[key] = pil_to_base64(img)
        else:
            images_b64[key] = None

    return JSONResponse({
        "success": True,
        "scenario": results.get("scenario", "Central Block Loss"),
        "loss_pct": results.get("loss_pct", "~4%"),
        "source": results.get("source", "Colab GPU"),
        "model": results.get("model", "MAT"),
        "metrics": {
            "psnr": results.get("psnr", 0),
            "ssim": results.get("ssim", -1),
            "lpips": results.get("lpips", -1),
        },
        "images": images_b64,
    })


@app.post("/api/process")
async def process_image(
    image: UploadFile = File(...),
    mask_type: str = Form("central"),
    custom_mask: str = Form(None),  # base64 encoded custom mask
):
    """
    Process an image through the full MAT pipeline:
    1. Load and resize image to 512x512
    2. Generate or use provided mask
    3. Run MAT inference (or fallback inpainting)
    4. Compute metrics (PSNR, LPIPS)
    5. Return all results
    """
    try:
        # 1. Load the uploaded image
        img_bytes = await image.read()
        original = Image.open(io.BytesIO(img_bytes)).convert("RGB").resize((512, 512))

        # 2. Generate or parse mask
        if mask_type == "custom" and custom_mask:
            mask = base64_to_pil(custom_mask).convert("L").resize((512, 512))
        else:
            mask = get_mask(mask_type, 512)

        # 3. Create the corrupted image (for display)
        import numpy as np
        mask_arr = np.array(mask)
        corrupted_arr = np.array(original).copy()
        corrupted_arr[mask_arr > 128] = 0  # Black out masked regions
        corrupted = Image.fromarray(corrupted_arr)

        # 4. Run inpainting (MAT via iopaint, or fallback to OpenCV)
        reconstructed = run_inpainting(original, mask)

        # 5. Compute metrics
        psnr = compute_psnr(original, reconstructed)
        ssim_score = compute_ssim(original, reconstructed)
        try:
            lpips_score = compute_lpips(original, reconstructed)
        except Exception:
            lpips_score = -1.0

        # 6. Return all images as base64
        return JSONResponse({
            "success": True,
            "original": pil_to_base64(original),
            "mask": pil_to_base64(mask.convert("RGB")),
            "corrupted": pil_to_base64(corrupted),
            "reconstructed": pil_to_base64(reconstructed),
            "metrics": {
                "psnr": psnr,
                "ssim": ssim_score,
                "lpips": lpips_score,
            }
        })

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/masks/preview/{mask_type}")
async def preview_mask(mask_type: str):
    """Get a preview of a mask type."""
    try:
        mask = get_mask(mask_type, 512)
        return JSONResponse({
            "mask": pil_to_base64(mask.convert("RGB")),
        })
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    print("Starting Packet Loss Recovery API...")
    device, device_name = check_device()
    print(f"Device: {device} ({device_name})")

    # Check if notebook results exist
    results_path = NOTEBOOK_DIR / "results.json"
    if results_path.exists():
        with open(results_path) as f:
            r = json.load(f)
        print(f"Notebook results: PSNR={r.get('psnr')} dB, LPIPS={r.get('lpips')}")
    else:
        print("Warning: No notebook results found. Run: python notebook_results.py")

    uvicorn.run(app, host="0.0.0.0", port=8000)
