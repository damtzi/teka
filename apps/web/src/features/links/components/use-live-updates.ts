import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { applyLiveMessage, openLiveConnection } from "#features/links/api/live-updates.ts";

// While signed in, keeps the user's lists and links up to date with the server's pushes (ADR 9).
// Mounted once, in the signed-in layout; another account gets a new connection.
export function useLiveUpdates(userId: string) {
	const queryClient = useQueryClient();
	useEffect(() => {
		const connection = openLiveConnection({
			onMessage: (data) => void applyLiveMessage(queryClient, userId, data),
			// Pushes sent while the socket was down are lost: refetch everything loaded instead.
			onReconnect: () => void queryClient.invalidateQueries({ queryKey: ["links", userId] })
		});
		return connection.close;
	}, [queryClient, userId]);
}
