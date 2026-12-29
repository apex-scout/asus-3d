// node parts/body/bonnet/build.mjs [part ...]   Writes the bonnet parcel to public/parts/body.
import { mirrored } from '../../lib/surface.mjs';
import { save } from './kit.mjs';
import { bonnet, S } from './panel.mjs';
import { scoop } from './scoop.mjs';
import { cloth, vent } from './vents.mjs';
import { cowl } from './cowl.mjs';
import { wipers } from './wipers.mjs';
import { badge, jet } from './small.mjs';

const wanted = process.argv.slice(2), want = (n) => !wanted.length || wanted.some((w) => n.startsWith(w)), flat = (p) => S.frame.param(p);
if (want('bonnet')) await save('bonnet', bonnet(), flat);
if (want('scoop')) await save('scoop', scoop(), flat);
if (want('vent')) { const m = vent(); await save('vent_l', m, cloth(m, 1)); await save('vent_r', mirrored(m), cloth(m, -1)); /* weave straight from above: along the rays of the skin it smeared on the flank */ }
if (want('cowl')) await save('cowl', cowl());
if (want('wipers')) await save('wipers', wipers());
if (want('washer')) { const m = jet(); await save('washer_jet_l', m); await save('washer_jet_r', mirrored(m)); }
if (want('badge')) await save('badge_front', badge());
