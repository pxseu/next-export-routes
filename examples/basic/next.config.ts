import { withExportRoutes } from "next-export-routes";

export default withExportRoutes({
	output: "export",
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "X-Frame-Options", value: "DENY" },
					{ key: "X-Content-Type-Options", value: "nosniff" },
				],
			},
		];
	},
	async redirects() {
		return [
			{ source: "/old-about", destination: "/about", permanent: true },
			{
				source: "/blog/:path*",
				destination: "https://example.com/:path*",
				permanent: false,
			},
			{
				source: "/search/:term",
				destination: "/about?q=:term",
				permanent: false,
			},
		];
	},
	async rewrites() {
		return [{ source: "/info", destination: "/about" }];
	},
});
