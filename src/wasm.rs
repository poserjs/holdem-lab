#![cfg(target_arch = "wasm32")]

use wasm_bindgen::prelude::*;

use crate::engine::{
    InspectKuhn3pStateRequest, InspectKuhn4pStateRequest, InspectKuhnStateRequest, OptimizeRequest,
    ReplayRequest, TrainRequest, inspect_kuhn_3p_state, inspect_kuhn_4p_state, inspect_kuhn_state,
    optimize, replay, train,
};

#[wasm_bindgen(start)]
pub fn initialize_panic_hook() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen]
pub fn train_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: TrainRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response = train(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}

#[wasm_bindgen]
pub fn optimize_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: OptimizeRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response = optimize(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}

#[wasm_bindgen]
pub fn replay_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: ReplayRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response = replay(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}

#[wasm_bindgen]
pub fn inspect_kuhn_state_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: InspectKuhnStateRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response =
        inspect_kuhn_state(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}

#[wasm_bindgen]
pub fn inspect_kuhn_3p_state_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: InspectKuhn3pStateRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response =
        inspect_kuhn_3p_state(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}

#[wasm_bindgen]
pub fn inspect_kuhn_4p_state_engine(request: JsValue) -> Result<JsValue, JsValue> {
    let request: InspectKuhn4pStateRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|error| JsValue::from_str(&error.to_string()))?;
    let response =
        inspect_kuhn_4p_state(request).map_err(|error| JsValue::from_str(&error.to_string()))?;
    serde_wasm_bindgen::to_value(&response).map_err(|error| JsValue::from_str(&error.to_string()))
}
