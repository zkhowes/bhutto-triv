import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  {
    // Next 16 enables experimental React compiler lint rules that were not part
    // of this app's previous Next 14 lint contract. Preserve existing runtime
    // behavior during the framework migration; adopt these rules incrementally.
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
];

export default config;
