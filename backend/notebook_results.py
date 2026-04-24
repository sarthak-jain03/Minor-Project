
import json
import base64
import os
import sys
import numpy as np
from PIL import Image
from io import BytesIO
from pathlib import Path

# Paths
NOTEBOOK_PATH = Path(__file__).parent.parent / "Untitled1.ipynb"
STATIC_DIR = Path(__file__).parent / "static" / "notebook"


def extract_notebook_figure():
    """Extract the matplotlib figure from the notebook's output cells."""
    with open(NOTEBOOK_PATH, "r", encoding="utf-8") as f:
        nb = json.load(f)

    # Find the cell with the matplotlib figure output (display_data with image/png)
    for cell in nb.get("cells", []):
        for output in cell.get("outputs", []):
            if output.get("output_type") == "display_data":
                img_data = output.get("data", {}).get("image/png")
                if img_data:
                    # The image data may be a string or list of strings
                    if isinstance(img_data, list):
                        img_data = "".join(img_data)
                    # Remove any whitespace/newlines
                    img_data = img_data.strip().replace("\n", "")
                    return img_data
    return None


def find_image_content_bounds(panel_arr, bg_threshold=245):
    """
    Find the actual image content area within a matplotlib subplot panel.
    Excludes title text at top, axis ticks/labels at bottom and sides,
    and whitespace padding.

    Strategy:
    1. Find the outermost non-white pixel bounding box (basic trim)
    2. Within that, detect the "main image block" by looking for rows/cols
       that are densely filled with non-background pixels (the actual photo
       vs sparse title text or axis ticks).

    Returns (top, bottom, left, right) of the actual image content.
    """
    h, w = panel_arr.shape[:2]
    gray = np.mean(panel_arr, axis=2) if panel_arr.ndim == 3 else panel_arr

    # Step 1: Basic non-white bounding box
    not_bg = gray < bg_threshold
    rows_any = np.any(not_bg, axis=1)
    cols_any = np.any(not_bg, axis=0)

    if not rows_any.any() or not cols_any.any():
        return 0, h, 0, w

    rmin_basic = np.where(rows_any)[0][0]
    rmax_basic = np.where(rows_any)[0][-1]
    cmin_basic = np.where(cols_any)[0][0]
    cmax_basic = np.where(cols_any)[0][-1]

    # Step 2: Find the dense image block.
    # The title text occupies sparse pixels at the top.
    # The actual image has rows where a large % of pixels are non-white.
    # We look for transitions from sparse (title) to dense (image content).

    row_density = np.sum(not_bg, axis=1) / w  # fraction of non-bg pixels per row

    # Find the first row (after rmin_basic) where density exceeds a threshold
    # Title text has density ~0.05-0.15, actual photo has density 0.5+
    density_threshold = 0.35
    image_top = rmin_basic
    for r in range(rmin_basic, rmax_basic + 1):
        if row_density[r] >= density_threshold:
            image_top = r
            break

    # Similarly, find the bottom of the image content (before axis ticks)
    image_bottom = rmax_basic
    for r in range(rmax_basic, image_top, -1):
        if row_density[r] >= density_threshold:
            image_bottom = r
            break

    # For columns, do the same - find the dense region
    col_density = np.sum(not_bg[image_top:image_bottom+1, :], axis=0) / max(1, image_bottom - image_top + 1)
    col_threshold = 0.35

    image_left = cmin_basic
    for c in range(cmin_basic, cmax_basic + 1):
        if col_density[c] >= col_threshold:
            image_left = c
            break

    image_right = cmax_basic
    for c in range(cmax_basic, image_left, -1):
        if col_density[c] >= col_threshold:
            image_right = c
            break

    # Add a tiny margin inward to ensure we don't capture axis borders
    margin = 2
    image_top = min(image_top + margin, image_bottom)
    image_bottom = max(image_bottom - margin, image_top)
    image_left = min(image_left + margin, image_right)
    image_right = max(image_right - margin, image_left)

    return image_top, image_bottom + 1, image_left, image_right + 1


def crop_figure_panels(figure_img):
    """
    Crop the matplotlib 1x3 subplot figure into 3 individual panels.
    Intelligently finds the actual image content area within each subplot,
    excluding matplotlib titles, axis ticks, and whitespace padding.
    """
    w, h = figure_img.size
    fig_arr = np.array(figure_img)

    # Each subplot occupies roughly 1/3 of the width
    panel_w = w // 3

    panels = []
    for i in range(3):
        # Get the rough panel region
        left = i * panel_w
        right = (i + 1) * panel_w if i < 2 else w
        panel_arr = fig_arr[:, left:right]

        # Find the actual image content within this panel
        top, bottom, pleft, pright = find_image_content_bounds(panel_arr)

        # Crop to just the image content
        content = panel_arr[top:bottom, pleft:pright]
        panel_img = Image.fromarray(content)

        print(f"  Panel {i}: raw {panel_arr.shape[1]}x{panel_arr.shape[0]} -> "
              f"content ({pleft},{top})-({pright},{bottom}) = "
              f"{pright-pleft}x{bottom-top}")

        panels.append(panel_img)

    return panels


def compute_psnr(original: Image.Image, reconstructed: Image.Image) -> float:
    """Compute PSNR between two PIL images."""
    orig = np.array(original.convert("RGB"), dtype=np.float64)
    recon = np.array(reconstructed.convert("RGB"), dtype=np.float64)

    # Resize to same dimensions if needed
    if orig.shape != recon.shape:
        reconstructed = reconstructed.resize(original.size, Image.LANCZOS)
        recon = np.array(reconstructed.convert("RGB"), dtype=np.float64)

    mse = np.mean((orig - recon) ** 2)
    if mse == 0:
        return float('inf')

    max_pixel = 255.0
    psnr = 20 * np.log10(max_pixel / np.sqrt(mse))
    return round(float(psnr), 2)


def compute_ssim(original: Image.Image, reconstructed: Image.Image) -> float:
    """Compute SSIM between two PIL images using scikit-image."""
    try:
        from skimage.metrics import structural_similarity as ssim

        orig = np.array(original.convert("RGB"))
        recon = np.array(reconstructed.convert("RGB"))

        if orig.shape != recon.shape:
            reconstructed = reconstructed.resize(original.size, Image.LANCZOS)
            recon = np.array(reconstructed.convert("RGB"))

        score = ssim(orig, recon, channel_axis=2, data_range=255)
        return round(float(score), 4)
    except Exception as e:
        print(f"[WARN] SSIM computation failed: {e}")
        return -1.0


def main():
    """Extract notebook results and save to static directory."""
    print("=" * 60)
    print("[*] Extracting results from Colab notebook...")
    print("[*] Using SMART panel cropping (excludes matplotlib chrome)")
    print("=" * 60)

    # Create output directory
    os.makedirs(STATIC_DIR, exist_ok=True)

    # Check notebook exists
    if not NOTEBOOK_PATH.exists():
        print(f"[ERROR] Notebook not found at: {NOTEBOOK_PATH}")
        sys.exit(1)

    print(f"[*] Reading notebook: {NOTEBOOK_PATH}")

    # Extract the figure
    b64_data = extract_notebook_figure()
    if not b64_data:
        print("[ERROR] No matplotlib figure found in notebook outputs!")
        sys.exit(1)

    print("[OK] Found matplotlib figure output")

    # Decode the base64 image
    img_bytes = base64.b64decode(b64_data)
    figure_img = Image.open(BytesIO(img_bytes)).convert("RGB")
    print(f"[*] Figure size: {figure_img.size[0]}x{figure_img.size[1]}")

    # Save the full figure
    figure_path = STATIC_DIR / "full_figure.png"
    figure_img.save(figure_path)
    print(f"[SAVED] Full figure: {figure_path}")

    # Crop into 3 panels using smart extraction
    print("\n[*] Smart panel extraction (excluding titles/axes)...")
    panels = crop_figure_panels(figure_img)
    panel_names = ["original", "mask", "reconstructed"]

    saved_panels = {}
    for panel, name in zip(panels, panel_names):
        # Resize to 512x512 for consistency using high-quality LANCZOS
        resized = panel.resize((512, 512), Image.LANCZOS)

        panel_path = STATIC_DIR / f"{name}.png"
        resized.save(panel_path)
        saved_panels[name] = str(panel_path)
        print(f"[SAVED] {name} panel: {panel_path} ({resized.size[0]}x{resized.size[1]})")

    # Compute metrics between original and reconstructed
    original = Image.open(STATIC_DIR / "original.png")
    reconstructed = Image.open(STATIC_DIR / "reconstructed.png")

    psnr = compute_psnr(original, reconstructed)
    print(f"\n[METRIC] Computed PSNR: {psnr} dB")

    ssim_score = compute_ssim(original, reconstructed)
    print(f"[METRIC] Computed SSIM: {ssim_score}")

    # Try LPIPS if available
    lpips_score = -1.0
    try:
        from metrics import compute_lpips
        lpips_score = compute_lpips(original, reconstructed)
        print(f"[METRIC] Computed LPIPS: {lpips_score}")
    except Exception as e:
        print(f"[WARN] LPIPS computation skipped: {e}")

    # Also create a corrupted version (original with mask applied)
    mask = Image.open(STATIC_DIR / "mask.png").convert("L")
    orig_arr = np.array(original.copy())
    mask_arr = np.array(mask)
    # The mask from the notebook shows white=hole, so pixels where mask is bright should be blacked out
    corrupted_arr = orig_arr.copy()
    corrupted_arr[mask_arr > 128] = 0
    corrupted = Image.fromarray(corrupted_arr)
    corrupted_path = STATIC_DIR / "corrupted.png"
    corrupted.save(corrupted_path)
    print(f"[SAVED] Corrupted image: {corrupted_path}")

    # Save results metadata
    results = {
        "scenario": "Central Block Loss (100x100)",
        "loss_pct": "~4%",
        "psnr": psnr,
        "ssim": ssim_score,
        "lpips": lpips_score,
        "images": {
            "original": "original.png",
            "mask": "mask.png",
            "corrupted": "corrupted.png",
            "reconstructed": "reconstructed.png",
            "full_figure": "full_figure.png",
        },
        "source": "Google Colab GPU (T4) - MAT model with iopaint",
        "model": "MAT (Places_512_FullData_G.pth)",
    }

    results_path = STATIC_DIR / "results.json"
    with open(results_path, "w") as f:
        json.dump(results, f, indent=2)
    print(f"\n[SAVED] Results metadata: {results_path}")

    print("\n" + "=" * 60)
    print("[OK] Notebook extraction complete!")
    print(f"   Output directory: {STATIC_DIR}")
    print(f"   PSNR: {psnr} dB")
    print(f"   SSIM: {ssim_score}")
    print(f"   LPIPS: {lpips_score}")
    print("=" * 60)


if __name__ == "__main__":
    main()
