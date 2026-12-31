"""Cuts the area around the route out of a Copernicus GLO-30 tile. Needs: pip install tifffile imagecodecs numpy
Usage: python tools/crop-dem.py Copernicus_DSM_COG_10_N14_00_E121_00_DEM.tif
Source: https://copernicus-dem-30m.s3.amazonaws.com/ (same file name, in a folder of that name)
Writes tools/data/dem.bin (int16, decimetres, north row first) and tools/data/dem.json."""
import json, sys
import numpy as np, tifffile
SOUTH, NORTH, WEST, EAST = 14.58, 14.64, 121.27, 121.36
tile = tifffile.imread(sys.argv[1])
n = tile.shape[0]
row0, row1 = int((15 - NORTH) * n), int((15 - SOUTH) * n)
col0, col1 = int((WEST - 121) * n), int((EAST - 121) * n)
cut = tile[row0:row1, col0:col1]
np.round(cut * 10).astype("<i2").tofile("tools/data/dem.bin")
# lat and lon are of the centre of the first cell
json.dump({"rows": cut.shape[0], "cols": cut.shape[1], "lat": 15 - (row0 + .5) / n, "lon": 121 + (col0 + .5) / n, "step": 1 / n}, open("tools/data/dem.json", "w"))
print(cut.shape, cut.min(), cut.max())
