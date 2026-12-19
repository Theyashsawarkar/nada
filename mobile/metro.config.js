const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// A package linked from outside this app (@ekatva/connect, from the ekatva
// checkout) takes its dependencies from this app: otherwise `expo` and
// `react-native` would come from that checkout too, a second React Native
// in the bundle, and the app stops answering touches.
const root = __dirname + path.sep;
const here = path.join(__dirname, "index.js");
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const outside = !context.originModulePath.startsWith(root);
  const bare = !name.startsWith(".") && !path.isAbsolute(name);
  const ctx = outside && bare ? { ...context, originModulePath: here } : context;
  return (resolve ?? ctx.resolveRequest)(ctx, name, platform);
};

module.exports = config;
