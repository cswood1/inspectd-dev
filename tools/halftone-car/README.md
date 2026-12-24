# Halftone car

Makes `public/vinadvocate/car-map.png`, the car the VINadvocate screens draw in halftone. It is an original crossover
shape, not a real model. Not part of the build.

`car.c` renders the shape and writes four floats per pixel (light, reflection position, shine, coverage). `build.py`
compiles it, fades the floor out and packs the first three into the PNG's red, green and blue:

```bash
python3 tools/halftone-car/build.py   # needs gcc, numpy and Pillow
```

`src/vinadvocate/halftone.js` reads the map. Red is the still light, green is where on the car the moving light lands,
and blue is how strongly each point shines back.
