/**
 * Find the handlers of a request.
 * Each path segment is tried as a static segment, then as a parameter, then as
 * "*", then the rest of the path as "**". A branch that does not end on a handler for this HTTP method is
 * given up, and the next one is tried from the same segment.
 */
export function findRouteHandler(routeNode, httpMethod, routePath) {
    return search(routeNode, httpMethod, routePath, 1, [])
}

/**
 * @param {number} start Index in routePath of the segment to match on this node
 * @param {string[]} captured Values captured on the branch being tried
 */
function search(node, httpMethod, routePath, start, captured) {
    // Every segment is matched
    if (start > routePath.length) return result(node, httpMethod, captured)

    const slash = routePath.indexOf("/", start)
    const end = slash === -1 ? routePath.length : slash
    const segment = routePath.substring(start, end)

    // Try a branch that captures a value: forget the value if the branch fails
    const capture = (nextNode) => {
        captured.push(segment)
        const found = search(nextNode, httpMethod, routePath, end + 1, captured)
        if (!found) captured.pop()
        return found
    }

    const child = node.children[segment]
    let found = child ? search(child, httpMethod, routePath, end + 1, captured) : null

    if (!found && node.param) found = capture(node.param)

    if (!found && node.wildcard) found = capture(node.wildcard)

    // "**" takes the rest of the path, with its leading slash
    if (!found && node.catchAll)
        found = result(node.catchAll, httpMethod, [...captured, routePath.substring(start - 1)])

    return found
}

function result(node, httpMethod, captured) {
    const requestHandlers = node.handler[httpMethod]
    if (!requestHandlers) return null

    const extractedParams = Object.create(null)
    node.captureNames[httpMethod].forEach((name, i) => (extractedParams[name] = captured[i]))
    return { requestHandlers, extractedParams }
}
