"""Check what Figure 1 (1978x512) contains - likely a 4-panel figure with higher resolution."""
import json
import base64
from PIL import Image
from io import BytesIO
from pathlib import Path
import numpy as np

NOTEBOOK_PATH = Path(__file__).parent.parent / "Untitled1.ipynb"

with open(NOTEBOOK_PATH, "r", encoding="utf-8") as f:
    nb = json.load(f)

fig_idx = 0
for i, cell in enumerate(nb.get("cells", [])):
    for j, output in enumerate(cell.get("outputs", [])):
        if output.get("output_type") == "display_data":
            img_data = output.get("data", {}).get("image/png")
            if img_data:
                if isinstance(img_data, list):
                    img_data = "".join(img_data)
                img_data = img_data.strip().replace("\n", "")
                
                if fig_idx == 1:  # Figure 1 - the 4-panel figure
                    img_bytes = base64.b64decode(img_data)
                    img = Image.open(BytesIO(img_bytes)).convert("RGB")
                    print(f"Figure 1 size: {img.size}")
                    img.save("static/notebook/figure1_debug.png")
                    
                    # Also save Figure 1 cell source for context
                    src = ''.join(cell['source']) if isinstance(cell['source'], list) else cell['source']
                    print(f"Cell source:\n{src[:500]}")
                    
                fig_idx += 1
