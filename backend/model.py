"""
Image inpainting module — Multi-stage pipeline for maximum quality.
Tries MAT model via iopaint first, falls back to advanced OpenCV + scikit-image pipeline.
"""
import io
import os
import tempfile
import shutil
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np


def run_inpainting(image: Image.Image, mask: Image.Image) -> Image.Image:
    """
    Run inpainting on the given image using the provided mask.
    Tries iopaint (MAT model) first, falls back to advanced multi-stage pipeline.

    Args:
        image: PIL Image (RGB, 512x512)
        mask: PIL Image (L mode, 512x512) — white (255) = regions to inpaint

    Returns:
        Reconstructed PIL Image (RGB, 512x512)
    """
    # Try iopaint MAT first
    try:
        return run_mat_inference(image, mask)
    except Exception as e:
        print(f"[WARN] iopaint/MAT failed: {e}")
        print("[INFO] Using advanced multi-stage inpainting pipeline...")

    # Advanced multi-stage pipeline
    try:
        return run_advanced_inpainting(image, mask)
    except Exception as e:
        print(f"[WARN] Advanced pipeline failed: {e}")
        print("[INFO] Falling back to scikit-image biharmonic inpainting...")

    # Fallback: scikit-image biharmonic
    try:
        return run_biharmonic_inpainting(image, mask)
    except Exception as e:
        print(f"[WARN] Biharmonic inpainting failed: {e}")
        print("[INFO] Falling back to basic OpenCV inpainting...")

    # Last resort: basic OpenCV
    return run_opencv_inpainting(image, mask)


def run_mat_inference(image: Image.Image, mask: Image.Image) -> Image.Image:
    """
    Run MAT inpainting via iopaint subprocess.
    """
    import subprocess

    tmpdir = tempfile.mkdtemp(prefix="mat_")

    try:
        img_dir = os.path.join(tmpdir, "input")
        mask_dir = os.path.join(tmpdir, "masks")
        out_dir = os.path.join(tmpdir, "output")
        os.makedirs(img_dir, exist_ok=True)
        os.makedirs(mask_dir, exist_ok=True)
        os.makedirs(out_dir, exist_ok=True)

        img_path = os.path.join(img_dir, "image.png")
        mask_path = os.path.join(mask_dir, "image.png")

        image = image.convert("RGB").resize((512, 512))
        mask = mask.convert("L").resize((512, 512))

        image.save(img_path)
        mask.save(mask_path)

        # Detect device
        device = "cpu"
        try:
            import torch
            if torch.cuda.is_available():
                device = "cuda"
        except ImportError:
            pass

        result = subprocess.run(
            [
                "python", "-m", "iopaint", "run",
                "--model", "mat",
                "--device", device,
                "--image", img_dir,
                "--mask", mask_dir,
                "--output", out_dir,
            ],
            capture_output=True,
            text=True,
            timeout=300,
        )

        if result.returncode != 0:
            raise RuntimeError(
                f"iopaint failed (exit code {result.returncode}): {result.stderr[:500]}"
            )

        # Load the output
        output_path = os.path.join(out_dir, "image.png")
        if not os.path.exists(output_path):
            output_files = list(Path(out_dir).glob("*.png"))
            if not output_files:
                raise FileNotFoundError(f"No output file found in {out_dir}")
            output_path = str(output_files[0])

        reconstructed = Image.open(output_path).convert("RGB")
        return reconstructed

    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def run_advanced_inpainting(image: Image.Image, mask: Image.Image) -> Image.Image:
    """
    Advanced multi-stage inpainting pipeline combining multiple algorithms
    for the best possible quality without a deep learning model.

    Pipeline:
    1. Multi-algorithm fusion (NS + Telea at multiple radii)
    2. Progressive inpainting from mask edges inward
    3. Poisson blending for seamless boundaries
    4. Edge-aware smoothing + unsharp masking for texture recovery
    """
    import cv2

    SIZE = 512
    img_arr = np.array(image.convert("RGB").resize((SIZE, SIZE)))
    mask_arr = np.array(mask.convert("L").resize((SIZE, SIZE)))

    # Ensure mask is binary
    _, mask_binary = cv2.threshold(mask_arr, 128, 255, cv2.THRESH_BINARY)

    # Check if mask has any white regions
    if np.sum(mask_binary) == 0:
        return image.convert("RGB").resize((SIZE, SIZE))

    # ==================================================
    # Stage 1: Progressive Edge-Inward Inpainting
    # ==================================================
    # Instead of inpainting the entire mask at once (which is blurry),
    # we erode the mask in layers and inpaint from the outside in.
    # This gives the algorithm more context at each step.
    print("  [Stage 1] Progressive edge-inward inpainting...")

    result = img_arr.copy()
    remaining_mask = mask_binary.copy()
    layer_thickness = 8  # pixels per layer
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (layer_thickness * 2 + 1, layer_thickness * 2 + 1))

    max_layers = 30
    for layer_idx in range(max_layers):
        if np.sum(remaining_mask) == 0:
            break

        # Erode the mask to get the next inner region
        eroded = cv2.erode(remaining_mask, kernel)

        # The current layer is the difference (the outer ring)
        current_layer = remaining_mask - eroded

        if np.sum(current_layer) == 0:
            # Remaining mask is smaller than the kernel — inpaint it all
            current_layer = remaining_mask.copy()
            eroded = np.zeros_like(remaining_mask)

        # Inpaint just this layer using a moderate radius
        radius = min(12 + layer_idx * 2, 30)
        result = cv2.inpaint(result, current_layer, inpaintRadius=radius, flags=cv2.INPAINT_NS)

        remaining_mask = eroded

    progressive_result = result.copy()

    # ==================================================
    # Stage 2: Multi-Algorithm Fusion
    # ==================================================
    # Run both NS and Telea on the original, then blend with progressive result
    print("  [Stage 2] Multi-algorithm fusion...")

    # Navier-Stokes with large radius (good for smooth fill)
    ns_result = cv2.inpaint(img_arr, mask_binary, inpaintRadius=20, flags=cv2.INPAINT_NS)

    # Telea (Fast Marching) — better at preserving edges
    telea_result = cv2.inpaint(img_arr, mask_binary, inpaintRadius=15, flags=cv2.INPAINT_TELEA)

    # Weighted blend: progressive (60%) + NS (20%) + Telea (20%)
    # Progressive result is usually best since it has more context per layer
    mask_float = (mask_binary / 255.0)[:, :, np.newaxis]
    blended = (
        progressive_result * 0.6 +
        ns_result * 0.2 +
        telea_result * 0.2
    ).astype(np.uint8)

    # Only blend in the masked region — keep originals intact
    result = img_arr.copy()
    mask_3ch = np.stack([mask_binary] * 3, axis=-1) > 128
    result[mask_3ch] = blended[mask_3ch]

    # ==================================================
    # Stage 3: Poisson Blending for Seamless Boundaries
    # ==================================================
    print("  [Stage 3] Poisson blending for seamless edges...")

    try:
        # Find the center of the masked region for seamless cloning
        ys, xs = np.where(mask_binary > 0)
        if len(ys) > 0 and len(xs) > 0:
            center_x = int((xs.min() + xs.max()) / 2)
            center_y = int((ys.min() + ys.max()) / 2)

            # Dilate mask slightly for the blend region
            blend_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
            blend_mask = cv2.dilate(mask_binary, blend_kernel)

            # seamlessClone expects center to be valid
            center_x = max(1, min(center_x, SIZE - 2))
            center_y = max(1, min(center_y, SIZE - 2))

            result = cv2.seamlessClone(
                result,          # source (inpainted)
                img_arr,         # destination (original)
                blend_mask,      # mask
                (center_x, center_y),  # center
                cv2.MIXED_CLONE  # MIXED_CLONE preserves gradients better
            )
    except Exception as e:
        print(f"    [WARN] Poisson blending skipped: {e}")

    # ==================================================
    # Stage 4: Post-Processing
    # ==================================================
    print("  [Stage 4] Post-processing (denoise + sharpen)...")

    # 4a. Edge-aware denoising — only in the masked region + border
    border_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    process_mask = cv2.dilate(mask_binary, border_kernel)
    process_region = process_mask > 0

    # Apply bilateral filter for edge-preserving smoothing
    smooth = cv2.bilateralFilter(result, d=9, sigmaColor=75, sigmaSpace=75)

    # Only apply smoothing in the inpainted + border region
    result_float = result.astype(np.float64)
    smooth_float = smooth.astype(np.float64)
    process_3ch = np.stack([process_region] * 3, axis=-1)

    # Soft transition: blend smoothed version at the center of the mask,
    # less at edges. Use distance transform for soft blending.
    dist = cv2.distanceTransform(mask_binary, cv2.DIST_L2, 5)
    if dist.max() > 0:
        dist_norm = dist / dist.max()
    else:
        dist_norm = dist
    # Higher distance from edge = more smoothing (center of hole)
    blend_weight = np.clip(dist_norm * 0.5, 0, 0.4)  # max 40% smoothing
    blend_weight_3ch = np.stack([blend_weight] * 3, axis=-1)

    result_float = result_float * (1 - blend_weight_3ch) + smooth_float * blend_weight_3ch

    # 4b. Unsharp masking — sharpen to recover texture detail
    blurred = cv2.GaussianBlur(result_float, (0, 0), sigmaX=2.0)
    sharpened = result_float + 0.4 * (result_float - blurred)

    # Only sharpen in the process region
    final = result_float.copy()
    final[process_3ch] = sharpened[process_3ch]

    # 4c. Color harmonization — match mean color of inpainted region to surrounding context
    # Get a ring around the mask (border region that isn't masked)
    outer_ring = cv2.dilate(mask_binary, border_kernel) - mask_binary
    ring_pixels = outer_ring > 0
    mask_pixels = mask_binary > 0

    if np.sum(ring_pixels) > 0 and np.sum(mask_pixels) > 0:
        for c in range(3):
            ring_mean = np.mean(final[ring_pixels, c])
            mask_mean = np.mean(final[mask_pixels, c])
            if mask_mean > 0:
                # Subtle color correction (blend 20% toward surrounding color)
                correction = (ring_mean - mask_mean) * 0.2
                final[mask_pixels, c] += correction

    result = np.clip(final, 0, 255).astype(np.uint8)

    return Image.fromarray(result)


def run_biharmonic_inpainting(image: Image.Image, mask: Image.Image) -> Image.Image:
    """
    High-quality inpainting using scikit-image's biharmonic method.
    Solves a biharmonic PDE for smooth, natural-looking fill.
    """
    from skimage.restoration import inpaint_biharmonic

    SIZE = 512
    img_arr = np.array(image.convert("RGB").resize((SIZE, SIZE)))
    mask_arr = np.array(mask.convert("L").resize((SIZE, SIZE)))

    # Normalize to [0, 1] for skimage
    img_float = img_arr.astype(np.float64) / 255.0
    mask_bool = mask_arr > 128

    # Run biharmonic inpainting
    result = inpaint_biharmonic(img_float, mask_bool, channel_axis=2)

    # Convert back to uint8
    result = (np.clip(result, 0, 1) * 255).astype(np.uint8)

    return Image.fromarray(result)


def run_opencv_inpainting(image: Image.Image, mask: Image.Image) -> Image.Image:
    """
    Fallback inpainting using OpenCV's Navier-Stokes and Telea algorithms.
    """
    import cv2

    img_arr = np.array(image.convert("RGB").resize((512, 512)))
    mask_arr = np.array(mask.convert("L").resize((512, 512)))

    # Ensure mask is binary (0 or 255)
    _, mask_binary = cv2.threshold(mask_arr, 128, 255, cv2.THRESH_BINARY)

    # Use Navier-Stokes based inpainting (better quality) with increased radius
    result = cv2.inpaint(img_arr, mask_binary, inpaintRadius=15, flags=cv2.INPAINT_NS)

    return Image.fromarray(result)


def check_device():
    """Check what compute device is available."""
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda", torch.cuda.get_device_name(0)
        else:
            return "cpu", "CPU (no CUDA GPU detected)"
    except ImportError:
        return "cpu", "CPU (PyTorch not found)"
