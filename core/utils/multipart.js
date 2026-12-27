/**
 * Parses a multipart/form-data body that has been read completely (RFC 7578).
 *
 * Node's own parser (Response.formData()) is not used: it differs from one Node version
 * to another, and loses the headers of each part and the type of text fields.
 */

const CRLF = "\r\n"
const [DASH, SPACE, TAB, CR, LF] = Buffer.from("- \t\r\n")

/**
 * The next delimiter, a line with "--boundary" (another part follows) or "--boundary--" (the end).
 * The same text elsewhere, or followed by something else, belongs to the content.
 */
const findDelimiter = (body, delimiter, from) => {
	for (let start = from; (start = body.indexOf(delimiter, start)) !== -1; start++) {
		let end = start + delimiter.length
		if (body[end] === DASH && body[end + 1] === DASH) return { start, end, last: true }
		while (body[end] === SPACE || body[end] === TAB) end++
		if (body[end] === CR && body[end + 1] === LF) return { start, end: end + 2, last: false }
	}
	throw new Error("Malformed multipart body: the closing boundary is missing")
}

const parseHeaders = (text) => {
	const headers = {}
	for (const line of text.split(CRLF)) {
		const colon = line.indexOf(":")
		if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim()
	}
	return headers
}

/** name="title" or name=title, null when it is missing or empty. */
const getParameter = (header, name) => {
	const match = new RegExp(`;\\s*${name}=(?:"([^"]*)"|([^\\s;"]+))`, "i").exec(header)
	return match?.[1] || match?.[2] || null
}

/**
 * @param {Buffer} body
 * @param {string} contentType - The Content-Type of the request, with its boundary.
 * @returns {{ name: string|null, headers: object, body: Buffer, filename: string|null, contentType: string|undefined }[]}
 * @throws {Error} When the body is malformed or cut short.
 */
export const parseMultipart = (body, contentType) => {
	const boundary = getParameter(contentType, "boundary")
	if (!boundary) throw new Error("Malformed multipart body: no boundary in Content-Type")

	// Each delimiter starts on a new line, but the body usually starts with the first one
	const delimiter = Buffer.from(`${CRLF}--${boundary}`)
	const parts = []
	const first = delimiter.subarray(CRLF.length)
	const startsWithIt = body.subarray(0, first.length).equals(first)
	let current = findDelimiter(body, startsWithIt ? first : delimiter, 0)

	while (!current.last) {
		// From the line break before the content: a part can be empty
		const next = findDelimiter(body, delimiter, current.end - 2)
		const content = body.subarray(current.end, next.start)
		const headersEnd = content.indexOf(CRLF + CRLF)
		const headers = parseHeaders(content.subarray(0, Math.max(headersEnd, 0)).toString())
		const disposition = headers["content-disposition"]
		if (!disposition) throw new Error("Malformed multipart body: a part has no Content-Disposition")

		parts.push({
			name: getParameter(disposition, "name"),
			headers,
			body: content.subarray(headersEnd + 4),
			filename: getParameter(disposition, "filename"),
			contentType: headers["content-type"],
		})
		current = next
	}
	return parts
}
