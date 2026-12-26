export class RouteNode {
	constructor() {
		this.handler = Object.create(null)
		this.captureNames = Object.create(null) // Names of the captured segments, by HTTP method
		this.children = Object.create(null)
		this.param = null
		this.paramName = null
		this.isOptional = false // Flag for optional parameters
		this.wildcard = null // "*": one segment
		this.catchAll = null // "**": the rest of the path
	}
}
