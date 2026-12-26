import {
	Folder,
	FolderId,
	FolderName,
	FolderNameTaken,
	FolderNotFound,
	InvalidCursor,
	LinksPage
} from "@teka/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { Authentication } from "./Authentication.ts";
import { pageQuery } from "./LinksApi.ts";

// Folders (ADR 12). A link's folder changes with `PATCH /links/:id`.
export class FoldersApi extends HttpApiGroup.make("folders")
	.add(
		// All of them, with how many links each has. Not paged.
		HttpApiEndpoint.get("list", "/", { success: Schema.Array(Folder) }),
		HttpApiEndpoint.post("create", "/", {
			payload: Schema.Struct({ name: FolderName }),
			success: Folder.pipe(HttpApiSchema.status(201)),
			error: FolderNameTaken.pipe(HttpApiSchema.status(409))
		}),
		HttpApiEndpoint.patch("rename", "/:id", {
			params: { id: FolderId },
			payload: Schema.Struct({ name: FolderName }),
			success: Folder,
			error: [
				FolderNotFound.pipe(HttpApiSchema.status(404)),
				FolderNameTaken.pipe(HttpApiSchema.status(409))
			]
		}),
		HttpApiEndpoint.delete("remove", "/:id", {
			params: { id: FolderId },
			success: HttpApiSchema.NoContent
		}),
		// The links in it, archived ones too, ordered like Home.
		HttpApiEndpoint.get("links", "/:id/links", {
			params: { id: FolderId },
			query: pageQuery,
			success: LinksPage,
			error: [
				InvalidCursor.pipe(HttpApiSchema.status(400)),
				FolderNotFound.pipe(HttpApiSchema.status(404))
			]
		})
	)
	.middleware(Authentication)
	.prefix("/folders") {}
