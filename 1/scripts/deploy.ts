import hre from "hardhat";

async function main() {
  const ethers = (hre as any).ethers;
  await ethers.provider.ready;

  const Od = await ethers.getContractFactory("OdLagnaSeedStorageFinal");
  const od = await Od.deploy();
  // ethers v6: waitForDeployment resolves when contract is deployed
  await (od as any).waitForDeployment?.();

  console.log("OdLagnaSeedStorageFinal deployed to:", od.target ?? od.address);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
