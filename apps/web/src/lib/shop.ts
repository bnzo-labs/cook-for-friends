import { serverEnv } from "./env"

export function isShopEnabled() {
  return serverEnv.SHOP_ENABLED === "1"
}

const shopPath = /^\/(?:fr\/|en\/)?(?:products|produits|desserts|cakes\/quote|gateaux\/soumission)(?:\/|$)/i

export function isShopPath(pathname: string) {
  try {
    return shopPath.test(decodeURIComponent(pathname))
  } catch {
    return shopPath.test(pathname)
  }
}
