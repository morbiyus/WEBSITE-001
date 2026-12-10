// VAZEDGAME — entry point.
import { route, start } from './lib/router.js';
import { restoreSession } from './lib/session.js';
import { mountHeader, mountFooter } from './ui/layout.js';
import { ensureDefs } from './ui/defs.js';
import { mountAmbience } from './ui/ambience.js';
import { homeView } from './views/home.js';
import { catalogView } from './views/catalog.js';
import { productView } from './views/product.js';
import { loginView, registerView } from './views/auth.js';
import { profileView } from './views/profile.js';
import { orderView } from './views/order.js';
import { adminView } from './views/admin.js';
import { howItWorksView, privacyView } from './views/info.js';
import { playView } from './views/play.js';
import { notFoundView } from './views/notfound.js';

route(/^\/$/, homeView);
route(/^\/katalog$/, catalogView);
route(/^\/oyunlar$/, catalogView);
route(/^\/mehsul\/([a-z0-9-]{1,60})$/, productView);
route(/^\/oyna\/([a-z0-9-]{1,60})$/, playView);
route(/^\/giris$/, loginView);
route(/^\/qeydiyyat$/, registerView);
route(/^\/profil$/, profileView);
route(/^\/sifaris\/([0-9a-f-]{36})$/, orderView);
route(/^\/admin$/, adminView);
route(/^\/nece-isleyir$/, howItWorksView);
route(/^\/mexfilik$/, privacyView);
route(null, () => notFoundView());

ensureDefs();
mountAmbience();
mountHeader(document.getElementById('site-header'));
mountFooter(document.getElementById('site-footer'));
restoreSession();
start();
