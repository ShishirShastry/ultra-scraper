"""Makes web/src/categories.json: the business types used in the data, counted over a few big cities."""
import collections, json, pathlib
import pyarrow.compute as pc
import pyarrow.dataset as ds
from build_index import BUCKET, filesystem

ROOT = pathlib.Path(__file__).resolve().parent.parent / "web"
CITIES = {"Bengaluru": (77.46, 12.83, 77.78, 13.14), "Delhi": (76.95, 28.45, 77.35, 28.80),
          "Udaipur": (73.6, 24.5, 73.8, 24.7), "Goa": (73.7, 15.2, 74.1, 15.65), "London": (-0.2, 51.45, 0.0, 51.55)}

release = json.loads((ROOT / "public" / "index.json").read_text())["release"]
data = ds.dataset(f"{BUCKET}/release/{release}/theme=places/type=place/", filesystem=filesystem(), format="parquet")
count, parents = collections.Counter(), {}
for box in CITIES.values():
    f = pc.field("bbox", "xmin")
    g = pc.field("bbox", "ymin")
    table = data.to_table(columns=["taxonomy"], filter=(f > box[0]) & (f < box[2]) & (g > box[1]) & (g < box[3]))
    for row in table.column("taxonomy").to_pylist():
        chain = (row or {}).get("hierarchy") or []
        for i, node in enumerate(chain):
            count[node] += 1
            parents[node] = chain[:i]
out = [[k, n, "/".join(parents[k])] for k, n in count.most_common() if n >= 3]
(ROOT / "src" / "categories.json").write_text(json.dumps(out, separators=(",", ":")))
print(len(out), "types")
