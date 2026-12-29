// Every part of the sides parcel. Run: node parts/body/sides/build.mjs
process.env.SIDES_ALL = '1';
for (const part of ['fuel_cap', 'panels', 'handle', 'scuttle', 'mirror']) await import('./' + part + '.mjs');
