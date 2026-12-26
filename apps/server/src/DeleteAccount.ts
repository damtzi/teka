import { UserId } from "@teka/domain";
import { Effect } from "effect";
import type { HttpServerResponse } from "effect/http";

/**
 * Runs better-auth's `/delete-user`, and once the account is gone tells the user's open tabs (ADR 14). Who
 * asked is looked up before, because the session goes with the account. The account is deleted by then, so a
 * failure to reach the tabs is only logged: their next request gets a 401.
 */
export const deleteAccount = <E1, R1, E2, R2, R3>(
	session: Effect.Effect<{ readonly user: { readonly id: string } } | null, E1, R1>,
	deleteUser: Effect.Effect<HttpServerResponse.HttpServerResponse, E2, R2>,
	closeTabs: (userId: UserId) => Effect.Effect<unknown, unknown, R3>
) =>
	Effect.gen(function* () {
		// A failed lookup is a server error (500), not a signed-out user.
		const current = yield* session.pipe(Effect.orDie);
		const response = yield* deleteUser;
		if (current !== null && response.status === 200) {
			yield* closeTabs(UserId.make(current.user.id)).pipe(
				Effect.catchCause((cause) =>
					Effect.logWarning("Couldn't close the tabs of a deleted account", cause)
				)
			);
		}
		return response;
	});
