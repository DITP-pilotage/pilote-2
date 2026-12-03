import { APIRequest } from "@playwright/test";
import { configuration } from "@/config";
import { OpenApiClient } from "./open-api.client";

export type AuthorizationHeader = {
  value?: string;
  skip?: boolean;
};

export async function createUnauthenticatedClient(
  request: APIRequest,
  authorization?: AuthorizationHeader,
): Promise<OpenApiClient> {
  const extraHTTPHeaders: Record<string, string> = {};

  if (authorization && !authorization.skip && authorization.value) {
    extraHTTPHeaders["Authorization"] = authorization.value;
  }

  const apiContext = await request.newContext({
    baseURL: configuration().baseUrl,
    extraHTTPHeaders,
  });

  return new OpenApiClient(apiContext);
}
