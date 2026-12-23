require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.34",
    settings: {
      optimizer: {
        enabled: true,
        runs: 20, // keeps FocusPet under the 24,576-byte limit; same as foundry.toml
      },
      viaIR: true,
      evmVersion: "cancun",
    },
  },
  sourcify: {
    enabled: true,
  },
  networks: {
    // A private copy of Celo for rehearsing an upgrade. Start it with:
    //   anvil --fork-url https://forno.celo.org
    fork: {
      url: "http://127.0.0.1:8545",
      timeout: 300000,
    },
    alfajores: {
      url: "https://rpc.ankr.com/celo_alfajores",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 44787,
    },
    celo: {
      url: "https://forno.celo.org",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 42220,
    },
  },
  etherscan: {
    apiKey: process.env.CELOSCAN_API_KEY || "",
    customChains: [
      {
        network: "celo",
        chainId: 42220,
        urls: {
          apiURL: "https://api.celoscan.io/api",
          browserURL: "https://celoscan.io",
        },
      },
      {
        network: "alfajores",
        chainId: 44787,
        urls: {
          apiURL: "https://api-alfajores.celoscan.io/api",
          browserURL: "https://alfajores.celoscan.io",
        },
      },
    ],
  },
};
