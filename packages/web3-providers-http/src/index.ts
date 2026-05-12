/*
This file is part of web3.js.

web3.js is free software: you can redistribute it and/or modify
it under the terms of the GNU Lesser General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

web3.js is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Lesser General Public License for more details.

You should have received a copy of the GNU Lesser General Public License
along with web3.js.  If not, see <http://www.gnu.org/licenses/>.
*/

import fetch from 'cross-fetch';
import {
	EthExecutionAPI,
	JsonRpcResponseWithResult,
	Web3APIMethod,
	Web3APIPayload,
	Web3APIReturnType,
	Web3APISpec,
	Web3BaseProvider,
	Web3ProviderStatus,
} from 'web3-types';
import {
	ConnectionTimeoutError,
	InvalidClientError,
	MethodNotImplementedError,
	ResponseError,
} from 'web3-errors';
import { HttpProviderOptions, HttpProviderRequestInit } from './types.js';

export { HttpProviderOptions, HttpProviderRequestInit } from './types.js';

export default class HttpProvider<
	API extends Web3APISpec = EthExecutionAPI,
> extends Web3BaseProvider<API> {
	private readonly clientUrl: string;
	private readonly httpProviderOptions: HttpProviderOptions | undefined;

	public constructor(clientUrl: string, httpProviderOptions?: HttpProviderOptions) {
		super();
		if (!HttpProvider.validateClientUrl(clientUrl)) throw new InvalidClientError(clientUrl);
		this.clientUrl = clientUrl;
		this.httpProviderOptions = httpProviderOptions;
	}

	private static validateClientUrl(clientUrl: string): boolean {
		return typeof clientUrl === 'string' ? /^http(s)?:\/\//i.test(clientUrl) : false;
	}

	private static getRequestTimeout(
		requestOptions?: HttpProviderRequestInit,
		providerOptions?: HttpProviderRequestInit,
		httpProviderOptions?: HttpProviderOptions,
	): number | undefined {
		for (const timeout of [
			requestOptions?.timeout,
			providerOptions?.timeout,
			httpProviderOptions?.timeout,
		]) {
			if (typeof timeout === 'number' && Number.isFinite(timeout) && timeout >= 0) {
				return timeout;
			}
		}

		return undefined;
	}

	private async fetchWithTimeout(
		requestOptions: RequestInit,
		timeout: number | undefined,
	): Promise<Response> {
		if (timeout === undefined) {
			return fetch(this.clientUrl, requestOptions);
		}

		const existingSignal = requestOptions.signal;
		const controller =
			typeof AbortController !== 'undefined' ? new AbortController() : undefined;
		const abort = () => controller?.abort();

		if (controller) {
			if (existingSignal?.aborted) {
				controller.abort();
			} else {
				existingSignal?.addEventListener('abort', abort, { once: true });
			}
		}

		let timeoutId: ReturnType<typeof setTimeout> | undefined;
		const timeoutPromise = new Promise<never>((_, reject) => {
			timeoutId = setTimeout(() => {
				controller?.abort();
				reject(new ConnectionTimeoutError(timeout));
			}, timeout);
		});

		try {
			return await Promise.race([
				fetch(this.clientUrl, {
					...requestOptions,
					signal: controller?.signal ?? requestOptions.signal,
				}),
				timeoutPromise,
			]);
		} finally {
			if (timeoutId !== undefined) clearTimeout(timeoutId);
			existingSignal?.removeEventListener('abort', abort);
		}
	}

	/* eslint-disable class-methods-use-this */
	public getStatus(): Web3ProviderStatus {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public supportsSubscriptions() {
		return false;
	}

	public async request<
		Method extends Web3APIMethod<API>,
		ResultType = Web3APIReturnType<API, Method>,
	>(
		payload: Web3APIPayload<API, Method>,
		requestOptions?: HttpProviderRequestInit,
	): Promise<JsonRpcResponseWithResult<ResultType>> {
		const providerOptions = this.httpProviderOptions?.providerOptions;
		const timeout = HttpProvider.getRequestTimeout(
			requestOptions,
			providerOptions,
			this.httpProviderOptions,
		);
		const providerOptionsCombined: HttpProviderRequestInit = {
			...providerOptions,
			...requestOptions,
		};
		delete providerOptionsCombined.timeout;

		const response = await this.fetchWithTimeout(
			{
				...providerOptionsCombined,
				method: 'POST',
				headers: {
					...providerOptionsCombined.headers,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(payload),
			},
			timeout,
		);
		if (!response.ok) {
			// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
			throw new ResponseError(await response.json(), undefined, undefined, response.status);
		}

		return (await response.json()) as JsonRpcResponseWithResult<ResultType>;
	}

	/* eslint-disable class-methods-use-this */
	public on() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public removeListener() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public once() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public removeAllListeners() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public connect() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public disconnect() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public reset() {
		throw new MethodNotImplementedError();
	}

	/* eslint-disable class-methods-use-this */
	public reconnect() {
		throw new MethodNotImplementedError();
	}
}

export { HttpProvider };
