// Session-local compatibility shim for published REA6.4.0's fixed120s default.
// Only extends the startup deadline; no target, authentication or license logic changes.
import {registerHooks} from 'node:module';
registerHooks({load(url,context,nextLoad){const result=nextLoad(url,context);if(url.endsWith('/rea-agents/dist/hopper/HopperClient.js')){const source=String(result.source),needle='options.startupTimeoutMs ?? 120_000';if(!source.includes(needle))throw Error('REA startup shim version mismatch');return {...result,source:source.replace(needle,'options.startupTimeoutMs ?? 900_000')};}return result;}});
