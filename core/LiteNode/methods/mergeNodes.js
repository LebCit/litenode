import { RouteNode } from "../RouteNode.js"

export function mergeNodes(currentNode, nodeToMerge, middlewares = []) {
	for (const [method, handlers] of Object.entries(nodeToMerge.handler)) {
		currentNode.handler[method] = [...middlewares, ...handlers]
		currentNode.captureNames[method] = nodeToMerge.captureNames[method]
	}

	for (const [pathSegment, subNode] of Object.entries(nodeToMerge.children)) {
		if (!currentNode.children[pathSegment]) {
			currentNode.children[pathSegment] = new RouteNode()
		}
		mergeNodes(currentNode.children[pathSegment], subNode, middlewares)
	}

	for (const kind of ["param", "wildcard", "catchAll"]) {
		if (!nodeToMerge[kind]) continue
		if (!currentNode[kind]) {
			currentNode[kind] = new RouteNode()
			currentNode[kind].paramName = nodeToMerge[kind].paramName
		}
		mergeNodes(currentNode[kind], nodeToMerge[kind], middlewares)
	}
}
