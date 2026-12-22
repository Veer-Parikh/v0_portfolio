/*
 * The site's files import each other without ".ts", which the bundler fills in and Node does not.
 * Loaded before the tests, so that they can use the real files.
 */
import { registerHooks } from "node:module"

registerHooks({
  resolve(name, from, next) {
    const ours = from.parentURL?.endsWith(".ts") && name.startsWith(".") && !/\.\w+$/.test(name)
    return next(ours ? `${name}.ts` : name, from)
  },
})
