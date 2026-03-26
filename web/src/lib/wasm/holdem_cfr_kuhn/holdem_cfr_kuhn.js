/* @ts-self-types="./holdem_cfr_kuhn.d.ts" */

import * as wasm from "./holdem_cfr_kuhn_bg.wasm";
import { __wbg_set_wasm } from "./holdem_cfr_kuhn_bg.js";
__wbg_set_wasm(wasm);
wasm.__wbindgen_start();
export {
    initialize_panic_hook, inspect_kuhn_3p_state_engine, inspect_kuhn_4p_state_engine, inspect_kuhn_state_engine, optimize_engine, replay_engine, train_engine
} from "./holdem_cfr_kuhn_bg.js";
