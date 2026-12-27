// Realistic starter / solution code used by code-lab assignments and the similarity fixtures.
export const LL_STARTER = `class Node:
    def __init__(self, val, nxt=None):
        self.val = val
        self.next = nxt


def reverse(head):
    """Reverse a singly linked list in place and return the new head."""
    # TODO: implement iteratively, O(n) time and O(1) extra space
    return head


def read_list():
    n = int(input())
    values = list(map(int, input().split())) if n else []
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head


if __name__ == "__main__":
    head = reverse(read_list())
    out = []
    while head:
        out.append(str(head.val))
        head = head.next
    print(" ".join(out))
`;

export const LL_AARAV_DRAFT = `class Node:
    def __init__(self, val, nxt=None):
        self.val = val
        self.next = nxt


def reverse(head):
    """Reverse a singly linked list in place and return the new head."""
    prev = None
    cur = head
    while cur:
        nxt = cur.next
        cur.next = prev
        prev = cur
        cur = nxt
    return prev


def read_list():
    n = int(input())
    values = list(map(int, input().split())) if n else []
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head


if __name__ == "__main__":
    head = reverse(read_list())
    out = []
    while head:
        out.append(str(head.val))
        head = head.next
    print(" ".join(out))
`;

/** Diya and Rohan hand in near-identical solutions (renamed variables, same comments and structure). */
const SHARED_BODY_A = `    # walk the list once and flip every pointer as we go
    previous = None
    current = head
    while current is not None:
        following = current.next
        current.next = previous
        previous = current
        current = following
    return previous
`;
const SHARED_BODY_B = `    # walk the list once and flip every pointer as we go
    prev_node = None
    curr_node = head
    while curr_node is not None:
        next_node = curr_node.next
        curr_node.next = prev_node
        prev_node = curr_node
        curr_node = next_node
    return prev_node
`;
const wrap = (body: string, names: [string, string]) => `class Node:
    def __init__(self, val, nxt=None):
        self.val = val
        self.next = nxt


def reverse(head):
    """Reverse a singly linked list in place and return the new head."""
${body}

def read_list():
    n = int(input())
    values = list(map(int, input().split())) if n else []
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head


if __name__ == "__main__":
    ${names[0]} = reverse(read_list())
    out = []
    while ${names[0]}:
        out.append(str(${names[0]}.val))
        ${names[0]} = ${names[0]}.${names[1]}
    print(" ".join(out))
`;
export const LL_DIYA = wrap(SHARED_BODY_A, ['head', 'next']);
export const LL_ROHAN = wrap(SHARED_BODY_B, ['result', 'next']);
export const SHARED_A = SHARED_BODY_A;
export const SHARED_B = SHARED_BODY_B;

export const LL_KABIR = `class Node:
    def __init__(self, val, nxt=None):
        self.val = val
        self.next = nxt


def reverse(head):
    """Reverse a singly linked list in place and return the new head."""
    # recursive version
    if head is None or head.next is None:
        return head
    rest = reverse(head.next)
    head.next.next = head
    head.next = None
    return rest


def read_list():
    n = int(input())
    values = list(map(int, input().split())) if n else []
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head


if __name__ == "__main__":
    head = reverse(read_list())
    out = []
    while head:
        out.append(str(head.val))
        head = head.next
    print(" ".join(out))
`;

export const CALC_STARTER = `def evaluate(tokens):
    """Evaluate a postfix expression given as a list of tokens."""
    stack = []
    # TODO
    return None


if __name__ == "__main__":
    print(evaluate(input().split()))
`;

export const CALC_SOLUTION = `def evaluate(tokens):
    """Evaluate a postfix expression given as a list of tokens."""
    stack = []
    ops = {
        "+": lambda a, b: a + b,
        "-": lambda a, b: a - b,
        "*": lambda a, b: a * b,
        "/": lambda a, b: a // b,
    }
    for t in tokens:
        if t in ops:
            b, a = stack.pop(), stack.pop()
            stack.append(ops[t](a, b))
        else:
            stack.append(int(t))
    return stack[0]


if __name__ == "__main__":
    print(evaluate(input().split()))
`;

export const PROJECTILE_SOLUTION = `import math

g = 9.81


def trajectory(v0, angle_deg, dt=0.01):
    a = math.radians(angle_deg)
    vx, vy = v0 * math.cos(a), v0 * math.sin(a)
    x = y = t = 0.0
    points = []
    while y >= 0:
        points.append((round(t, 2), round(x, 2), round(y, 2)))
        t += dt
        x = vx * t
        y = vy * t - 0.5 * g * t * t
    return points


if __name__ == "__main__":
    v0, angle = map(float, input().split())
    pts = trajectory(v0, angle)
    print(f"range={pts[-1][1]:.1f} apex={max(p[2] for p in pts):.1f}")
`;

export const PROJECTILE_STARTER = `import math

g = 9.81


def trajectory(v0, angle_deg, dt=0.01):
    """Return a list of (t, x, y) samples until the projectile lands."""
    # TODO
    return []


if __name__ == "__main__":
    v0, angle = map(float, input().split())
    pts = trajectory(v0, angle)
    print(f"range={pts[-1][1]:.1f} apex={max(p[2] for p in pts):.1f}")
`;

export const BST_STARTER = `class TreeNode:
    def __init__(self, key):
        self.key = key
        self.left = None
        self.right = None


def insert(root, key):
    # TODO
    return root


def inorder(root):
    # TODO
    return []
`;

export const ESSAY_TEXT = `Amortized analysis lets us charge the cost of an expensive operation to the cheap operations that came before it. In a dynamic array, appending is O(1) most of the time, but when the buffer is full we allocate a new one twice the size and copy every element. A single append can therefore cost O(n).

Using the aggregate method, n appends cost at most n + (1 + 2 + 4 + ... + n) = n + 2n - 1 < 3n, so the amortized cost per append is O(1). The accounting method gives the same answer: charge 3 credits per append, spend 1 on the write itself and bank 2 to pay for the later copy of this element and one element from the older half.

In practice the constant factor matters. A growth factor of 2 wastes up to half the memory, while 1.5 reuses freed blocks more easily. Python lists over-allocate by roughly 12.5%, trading a few more reallocations for tighter memory use.`;
