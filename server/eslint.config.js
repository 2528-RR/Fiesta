const globals=require('globals')
module.exports=[require('@eslint/js').configs.recommended,{languageOptions:{sourceType:'commonjs',globals:{...globals.node,...globals.jest}}}]
