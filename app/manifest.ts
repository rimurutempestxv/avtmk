import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AVT - Ask · Verify · Trust",
    short_name: "AVT",
    description:
      "Verified crypto market intelligence powered by live CoinMarketCap data, plain-English research, TradingView charts, and VERA voice guide.",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0c",
    theme_color: "#0a0a0c",
    icons: [
      {
        src: "/brand/avt-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}
