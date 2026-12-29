# apartment-tour

A 360° walk through an apartment, with a 3D model built from the architectural plan.

    npm install
    npm run dev

Open http://localhost:5180

## The surroundings

The neighbourhood is modelled from OpenStreetMap (© OpenStreetMap contributors, ODbL), stored in `src/city.json`.
The apartment sits high in its tower, with the balcony facing the sea.
The apartment is solid and the rest of its tower is see-through. So is the neighbouring tower. The light is a clear summer day at 1 PM. Heights of buildings without map data are estimates.

Rooms open on the photos. Use the Photo / 3D switch in any room to see the model. “The view” opens the balcony in 3D.

## Inside the 3D rooms

Everything comes from the plan set: dropped ceilings, lamps, sockets, switches, air conditioning, sprinklers, smoke detectors and bathroom fittings. The lists are in `src/home.js`, in plan coordinates.
Room light is calculated ahead of time and stored in `src/baked/`. After changing walls, fixtures, ceilings, lamps or fittings, run:

    npm run bake

It takes about a minute. Without it the light lands in the wrong places.

## Adding the real photos

Put each 360 photo in `src/panos/`, named by its spot number on the plan: `01.jpg`, `02.jpg` … `20.jpg`.
Spots without a photo show `placeholder.jpg`.

The left edge of each photo faces the balcony (north). If a photo is rotated, set `yawOffset` (degrees) for that spot in `src/home.js`; the default is 180. `src/panos/small` holds lighter copies for phones.
