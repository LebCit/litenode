/**
 * Tell whether this exact route is registered. Unlike findRouteHandler(), it
 * looks for the route ("/users/:id"), not for a route that matches a URL.
 */
export function hasRoute(routeNode, httpMethod, routePath) {
    let node = routeNode
    for (const segment of routePath.slice(1).split("/")) {
        if (segment === "*") node = node.wildcard
        else if (segment === "**") node = node.catchAll
        else if (segment[0] === ":") node = node.param
        else node = node.children[segment]
        if (!node) return false
    }
    return Boolean(node.handler[httpMethod])
}
