import { assertThat } from '../helpers';

class Graph {
    private nodes: Map<string, Node> = new Map();

    addNode(value: string) {
        if (!this.nodes.has(value)) {
            this.nodes.set(value, new Node(value));
        }
    }

    addEdge(from: string, to: string) {
        const fNode = this.nodes.get(from);
        const tNode = this.nodes.get(to);
        assertThat(fNode && tNode, `Both nodes must exist to add an edge`);

        fNode.addNeighbour(tNode);
        tNode.addNeighbour(fNode);
    }

    findRoute(from: string, to: string): string[] | null {
        const startNode = this.nodes.get(from);
        const endNode = this.nodes.get(to);
        assertThat(
            startNode && endNode,
            `Both nodes must exist to find a route`,
        );

        const visited = new Set<string>();
        /*
            BFS to find the shortest path
        */
        const queue: Array<{ node: Node; path: string[] }> = [
            { node: startNode, path: [startNode.value] },
        ];

        while (queue.length > 0) {
            const { node, path } = queue.shift()!;
            if (node.value === endNode.value) {
                return path;
            }

            visited.add(node.value);

            for (const neighbour of node) {
                if (!visited.has(neighbour.value)) {
                    queue.push({
                        node: neighbour,
                        path: [...path, neighbour.value],
                    });
                }
            }
        }

        return null;
    }
}

class Node {
    private neighbours: Node[] = [];

    constructor(public readonly value: string) {}

    addNeighbour(node: Node) {
        this.neighbours.push(node);
    }

    [Symbol.iterator]() {
        return this.neighbours.values();
    }
}

export const createMap = (routeMap: string) => {
    const connections = routeMap.split(',').map((conn) => conn.split(':'));

    const graph = new Graph();
    for (const [from, to] of connections) {
        assertThat(from && to, `Invalid connection format: ${from}:${to}`);
        graph.addNode(from);
        graph.addNode(to);
        graph.addEdge(from, to);
    }

    return graph;
};
