import { meros } from "./meros.js"

export const bodyParser = (handlers, customMaxRequestSize) => async (req, res) => {
	const contentType = req.headers["content-type"]
	const maxRequestSize = customMaxRequestSize ? customMaxRequestSize * 1024 * 1024 : 1024 * 1024

	if (req.headers["content-length"] > maxRequestSize) {
		res.writeHead(413)
		return res.end("Request Entity Too Large")
	}

	if (/^multipart\/form-data/.test(contentType)) {
		function getFileName(headers) {
			const contentDisposition = headers["content-disposition"]
			const fileNameMatch = /filename="([^"]+)"/.exec(contentDisposition)
			return fileNameMatch ? fileNameMatch[1] : null
		}

		const chunks = await meros(req, { multiple: true })
		const data = {}

		for await (const parts of chunks) {
			for (const part of parts) {
				const contentDisposition = part.headers["content-disposition"]
				const nameMatch = contentDisposition.match(/name="([^"]+)"/)

				if (nameMatch && !UNSAFE_KEYS.has(nameMatch[1])) {
					const partName = nameMatch[1]
					const contentType = part.headers["content-type"]
					if (!data[partName]) {
						data[partName] = []
					}
					data[partName].push({
						headers: part.headers,
						body: part.body,
						filename: getFileName(part.headers),
						contentType: contentType,
					})
				}
			}
		}

		req.body = data
		await handlers[handlers.length - 1](req, res, data)
	} else {
		const body = await readBody(req, maxRequestSize)
		if (body === TOO_LARGE) {
			res.writeHead(413, { Connection: "close" })
			return res.end("Request Entity Too Large")
		}
		if (body === ABORTED) return

		let data
		try {
			if (body === "") {
				data = {} // No body, whatever the type: DELETE requests rarely have one
			} else if (/^application\/json/.test(contentType)) {
				data = JSON.parse(body)
			} else if (/^application\/x-www-form-urlencoded/.test(contentType)) {
				data = parseFormUrlEncoded(body)
			} else {
				res.writeHead(415)
				return res.end("Unsupported Media Type")
			}
		} catch (error) {
			console.error("Error parsing data:", error)
			res.writeHead(400)
			return res.end("Invalid data")
		}

		req.body = data
		// Outside of the try block: an error of the handler is not a parsing error, it goes to onError()
		await handlers[handlers.length - 1](req, res, data)
	}
}

const TOO_LARGE = Symbol("too large")
const ABORTED = Symbol("aborted")

const readBody = async (req, maxSize) => {
	const chunks = []
	let size = 0
	try {
		// Keep the connection open when stopping early: the client still has to receive the 413
		for await (const chunk of req.iterator({ destroyOnReturn: false })) {
			size += chunk.length
			if (size > maxSize) return TOO_LARGE
			chunks.push(chunk)
		}
	} catch {
		return ABORTED // The client closed the connection
	}
	return Buffer.concat(chunks).toString()
}

const parseFormUrlEncoded = (body) => {
	const params = new URLSearchParams(body)
	const data = {}

	for (const [key, value] of params.entries()) {
		assignNestedProperty(data, key, value)
	}

	return data
}

// Keys that would reach Object.prototype: "__proto__[x]=1" must not set ({}).x
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])

const assignNestedProperty = (obj, key, value) => {
	const keys = key.match(/[^[\]]+/g) // Split the key by [ and ] to get nested keys
	if (!keys || keys.some((k) => UNSAFE_KEYS.has(k))) return
	keys.reduce((acc, currentKey, index) => {
		if (index === keys.length - 1) {
			acc[currentKey] = value // Assign the value to the last key
		} else {
			acc[currentKey] = acc[currentKey] || {} // Create nested object if it doesn't exist
		}
		return acc[currentKey]
	}, obj)
}
