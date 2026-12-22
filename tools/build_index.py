"""Makes web/public/index.json: where each area's listings sit in the open Overture places files.

Overture publishes a new release every month and deletes old ones after about 60 days,
so run this again once a month:  python tools/build_index.py   (needs: pip install pyarrow)
"""
import json, os, pathlib
from concurrent.futures import ThreadPoolExecutor
import pyarrow.fs as fs
import pyarrow.parquet as pq

BUCKET = "overturemaps-us-west-2"
OUT = pathlib.Path(__file__).resolve().parent.parent / "web" / "public" / "index.json"


def filesystem():
    kw = dict(anonymous=True, region="us-west-2")
    if os.environ.get("HTTPS_PROXY"):
        kw["proxy_options"] = os.environ["HTTPS_PROXY"]
    if os.environ.get("SSL_CERT_FILE"):
        kw["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    return fs.S3FileSystem(**kw)


def read_file(s3, info):
    meta = pq.ParquetFile(info.path, filesystem=s3).metadata
    paths = [meta.schema.column(i).path for i in range(meta.num_columns)]
    cols = [paths.index("bbox." + n) for n in ("xmin", "ymin", "xmax", "ymax")]
    groups = []
    for g in range(meta.num_row_groups):
        rg = meta.row_group(g)
        st = [rg.column(c).statistics for c in cols]
        box = [st[0].min, st[1].min, st[2].max, st[3].max]
        size = sum(rg.column(c).total_compressed_size for c in range(meta.num_columns))
        groups.append([round(v, 3) for v in box] + [rg.num_rows, size // 1000])
    return {"key": info.path.split("/", 1)[1], "size": info.size, "footer": meta.serialized_size + 8, "groups": groups}


def main():
    s3 = filesystem()
    releases = sorted(f.base_name for f in s3.get_file_info(fs.FileSelector(BUCKET + "/release")))
    release = releases[-1]
    files = s3.get_file_info(fs.FileSelector(f"{BUCKET}/release/{release}/theme=places/type=place"))
    files = sorted((f for f in files if f.path.endswith(".parquet")), key=lambda f: f.path)
    with ThreadPoolExecutor(8) as pool:
        entries = list(pool.map(lambda f: read_file(s3, f), files))
    OUT.write_text(json.dumps({"release": release, "files": entries}, separators=(",", ":")))
    print(release, len(entries), "files,", sum(g[4] for e in entries for g in e["groups"]), "places,", OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
