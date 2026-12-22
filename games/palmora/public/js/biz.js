/* Palmora businesses: buy the shops and showrooms round the city from your phone (Property), and each pays its
   takings into your account every six game hours (S.biz, S.bizT). You cannot hold up a store of your own. */
'use strict';

const BIZ_DEFS = [
  { id: 'mart1', price: 18000, pay: 900 },
  { id: 'pizza', price: 28000, pay: 1400 },
  { id: 'barber1', price: 35000, pay: 1750 },
  { id: 'diner', price: 48000, pay: 2500 },
  { id: 'cloth1', price: 70000, pay: 3700 },
  { id: 'gas', price: 95000, pay: 5200 },
  { id: 'spray2', price: 130000, pay: 7400 },
  { id: 'boats', price: 240000, pay: 14000 },
  { id: 'cars', price: 380000, pay: 23000 },
];
const BIZ_EVERY = 0.25; // of a day
const BIZ_now = () => S.day + S.time / 24;
const BIZ_take = () => BIZ_DEFS.reduce((n, b) => n + (S.biz.includes(b.id) ? b.pay : 0), 0);
function BIZ_buy(id) {
  const b = BIZ_DEFS.find((x) => x.id === id);
  if (!b || S.biz.includes(id)) return;
  if (!spend(b.price)) return toast(`You need ${money(b.price)} for ${PLACE[id].name}.`);
  if (!S.biz.length) S.bizT = BIZ_now();
  S.biz.push(id);
  sfx('pass');
  toast(`${PLACE[id].name} is yours. It pays ${money(b.pay)} every 6 hours.`, 4000);
  writeSave();
}
function BIZ_update() {
  if (!S.biz.length) return;
  const now = BIZ_now();
  if (!S.bizT || S.bizT > now) S.bizT = now;
  const n = Math.floor((now - S.bizT) / BIZ_EVERY + 1e-6);
  if (n < 1) return;
  S.bizT += n * BIZ_EVERY;
  const sum = BIZ_take() * Math.min(n, 8);
  earn(sum, 'Businesses');
  toast(`Your ${S.biz.length > 1 ? S.biz.length + ' businesses' : 'business'} paid ${money(sum)}.`, 3200);
}
function BIZ_html() {
  let h = `<h4>Businesses${S.biz.length ? ` · ${money(BIZ_take())} every 6 hours` : ''}</h4><div class="glist">`;
  for (const b of BIZ_DEFS) {
    const p = PLACE[b.id],
      own = S.biz.includes(b.id);
    h += `<div class="gi"><i class="hi${own ? ' own' : ''}">${UI_icon('shop')}</i><span>${esc(p.name)}<small>${own ? `Yours · pays ${money(b.pay)}` : `${money(b.price)} · pays ${money(b.pay)}`}</small></span><button data-wpx="${p.door.x}" data-wpz="${p.door.z}">Show</button>${own ? '' : `<button data-biz="${b.id}"${S.money < b.price ? ' class="dim"' : ''}>Buy</button>`}</div>`;
  }
  return h + '</div>';
}
