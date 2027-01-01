---
title: Queue, Deque và Stack
sidebar_label: Queue, Deque, Stack
description: Hai nhóm method của Queue, ArrayDeque làm stack và queue, vì sao không dùng class Stack, PriorityQueue là binary heap.
tags: [collections]
---

## Câu hỏi tự hỏi

- `offer`/`poll`/`peek` khác `add`/`remove`/`element` thế nào?
- Muốn dùng stack trong Java thì dùng class nào? Tại sao không nên dùng `Stack`?
- `PriorityQueue` hoạt động thế nào? Duyệt nó có ra thứ tự sắp xếp không?

## Queue: hai nhóm method

`Queue` là hàng đợi **FIFO** (vào trước ra trước). Mỗi thao tác có **hai phiên bản**, khác nhau ở cách báo lỗi:

| Thao tác | Ném exception khi lỗi | Trả về giá trị đặc biệt |
|---|---|---|
| Thêm vào cuối | `add(e)`: ném `IllegalStateException` nếu đầy | `offer(e)`: trả về `false` |
| Lấy ra và xóa phần tử đầu | `remove()`: ném `NoSuchElementException` nếu rỗng | `poll()`: trả về `null` |
| Xem phần tử đầu (không xóa) | `element()`: ném `NoSuchElementException` | `peek()`: trả về `null` |

Trong thực tế thường dùng nhóm `offer`/`poll`/`peek`. Vì `poll` và `peek` dùng `null` để báo "rỗng", hầu hết các queue **không cho phép thêm phần tử `null`**.

## Deque: hàng đợi hai đầu

`Deque` (đọc là "deck", double-ended queue) cho thêm và lấy ở **cả hai đầu**, nên dùng được cả làm **queue** lẫn **stack**:

| Dùng như | Thêm | Lấy ra | Xem |
|---|---|---|---|
| Queue (FIFO) | `offerLast` / `offer` | `pollFirst` / `poll` | `peekFirst` / `peek` |
| Stack (LIFO) | `push` (= `addFirst`) | `pop` (= `removeFirst`) | `peek` |

**`ArrayDeque`** là lựa chọn mặc định: một mảng vòng (circular array) tự lớn lên, thêm và lấy ở hai đầu đều O(1), nhanh hơn `LinkedList` và `Stack`.

### Vì sao không dùng class `Stack`?

`Stack` là class có từ Java 1.0, kế thừa `Vector`:
- Mọi method đều `synchronized`, nên chậm một cách không cần thiết.
- Vì kế thừa `Vector`, nó có cả `get(i)`, `add(i, e)`, `remove(i)`, cho phép chèn vào **giữa** stack, phá vỡ ý nghĩa LIFO. Đây là ví dụ kinh điển của việc dùng kế thừa sai chỗ (đáng ra phải là composition).

Tài liệu chính thức của Java cũng khuyên dùng `Deque` thay cho `Stack`.

## PriorityQueue: luôn lấy ra phần tử ưu tiên nhất

`PriorityQueue` **không phải** FIFO. `poll()` luôn trả về phần tử **nhỏ nhất** theo thứ tự tự nhiên hoặc theo `Comparator`. Bên trong là một **binary heap** đặt trong mảng:

- `offer` và `poll`: O(log n).
- `peek`: O(1).
- **Duyệt bằng iterator hoặc in ra thì KHÔNG ra thứ tự sắp xếp**, vì heap chỉ đảm bảo phần tử ở gốc là nhỏ nhất.

```java title="QueueDequeDemo.java"
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.PriorityQueue;
import java.util.Queue;

public class QueueDequeDemo {
    // Stack: kiểm tra dấu ngoặc có cân bằng không
    static boolean isBalanced(String s) {
        Deque<Character> stack = new ArrayDeque<>();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '(', '[', '{' -> stack.push(c);
                case ')' -> { if (stack.isEmpty() || stack.pop() != '(') return false; }
                case ']' -> { if (stack.isEmpty() || stack.pop() != '[') return false; }
                case '}' -> { if (stack.isEmpty() || stack.pop() != '{') return false; }
                default -> { }
            }
        }
        return stack.isEmpty();
    }

    record Task(String name, int priority) {}

    public static void main(String[] args) {
        System.out.println(isBalanced("{[()()]}"));  // true
        System.out.println(isBalanced("([)]"));      // false

        // Queue: xử lý lần lượt theo thứ tự đến
        Queue<String> orders = new ArrayDeque<>();
        orders.offer("đơn 1");
        orders.offer("đơn 2");
        System.out.println(orders.poll() + ", còn lại " + orders); // đơn 1, còn lại [đơn 2]
        orders.poll();
        System.out.println(orders.poll());           // null: rỗng thì poll trả về null

        // PriorityQueue: việc ưu tiên cao (số nhỏ) được lấy ra trước
        PriorityQueue<Task> tasks = new PriorityQueue<>(Comparator.comparingInt(Task::priority));
        tasks.offer(new Task("viết báo cáo", 3));
        tasks.offer(new Task("sửa lỗi production", 1));
        tasks.offer(new Task("họp", 2));
        while (!tasks.isEmpty()) System.out.print(tasks.poll().name() + " → ");
        System.out.println("xong");

        // Top 3 số lớn nhất: giữ một min-heap kích thước 3, O(n log k)
        PriorityQueue<Integer> top = new PriorityQueue<>();
        for (int x : List.of(5, 1, 9, 3, 7, 8, 2)) {
            top.offer(x);
            if (top.size() > 3) top.poll();          // bỏ số nhỏ nhất trong heap
        }
        System.out.println(top);                     // 3 số lớn nhất, nhưng KHÔNG chắc đúng thứ tự khi in
    }
}
```

:::tip[Áp dụng thực tế]
Bài toán "top K phần tử lớn nhất" dùng min-heap kích thước K, đạt O(n log K) thay vì sắp xếp cả mảng O(n log n). Đây là dạng bài thuật toán hay gặp. Còn queue dùng chung giữa nhiều thread (producer-consumer) thì dùng `BlockingQueue`, sẽ học ở phần Concurrency.
:::

## Tự kiểm tra

<details>
<summary>In ra một PriorityQueue chứa 5, 1, 9, 3 thì có chắc ra [1, 3, 5, 9] không?</summary>

Không. `toString` duyệt mảng heap theo thứ tự lưu trữ, chỉ đảm bảo phần tử đầu là nhỏ nhất. Muốn lấy theo thứ tự thì gọi `poll()` liên tục, hoặc copy ra list rồi sắp xếp.
</details>

<details>
<summary>Tại sao ArrayDeque không cho thêm null?</summary>

Vì `poll()`, `peek()` và các method tương tự dùng `null` để báo "deque rỗng". Nếu cho phép phần tử `null`, sẽ không phân biệt được "rỗng" với "lấy ra được phần tử null".
</details>

## Thực hành

### 1. Đoán kết quả



```java title="DequePredict.java"
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.NoSuchElementException;
import java.util.PriorityQueue;
import java.util.Queue;
import java.util.List;

public class DequePredict {
    public static void main(String[] args) {
        Deque<Integer> d = new ArrayDeque<>();
        d.push(1);
        d.offer(2);
        d.push(3);
        d.addLast(4);
        System.out.println(d);                                      // (1)
        System.out.println(d.pop() + " " + d.pollLast() + " " + d.peek()); // (2)
        System.out.println(d);                                      // (3)
        Queue<Integer> empty = new ArrayDeque<>();
        System.out.println(empty.peek());                           // (4)
        try {
            empty.remove();
        } catch (NoSuchElementException e) {
            System.out.println("NoSuchElementException");           // (5)
        }
        PriorityQueue<String> pq = new PriorityQueue<>(List.of("cam", "An", "bơ"));
        System.out.println(pq.poll() + " " + pq.poll());            // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[3, 1, 2, 4]
3 4 1
[1, 2]
null
NoSuchElementException
An bơ
```

- (1) `push` thêm vào **đầu**, `offer` và `addLast` thêm vào **cuối**.
- (2) `pop` lấy ở đầu, `pollLast` lấy ở cuối, `peek` chỉ xem phần tử đầu.
- (4), (5) Cùng một tình huống rỗng, một nhóm method trả về `null`, nhóm kia ném exception.
- (6) Thứ tự mặc định của `String` xếp chữ hoa trước chữ thường.
</details>

### 2. Sửa lỗi

Việc khẩn cấp nhất lại được xử lý cuối cùng. Số nhỏ hơn nghĩa là ưu tiên hơn.

```java title="PriorityBug.java"
import java.util.PriorityQueue;

public class PriorityBug {
    record Job(String name, int priority) { }

    public static void main(String[] args) {
        PriorityQueue<Job> queue = new PriorityQueue<>((a, b) -> a.priority() - b.priority());
        queue.offer(new Job("khẩn cấp", -10));
        queue.offer(new Job("lúc nào cũng được", Integer.MAX_VALUE));
        queue.offer(new Job("bình thường", 0));
        while (!queue.isEmpty()) System.out.println(queue.poll().name());
    }
}
```

<details>
<summary>Lời giải</summary>

`Integer.MAX_VALUE - (-10)` tràn số và thành số âm, nên việc ít quan trọng nhất bị coi là ưu tiên hơn việc khẩn cấp. Dùng `Integer.compare` hoặc `Comparator.comparingInt(Job::priority)`.

```java
PriorityQueue<Job> queue = new PriorityQueue<>((a, b) -> Integer.compare(a.priority(), b.priority()));
```
</details>

### 3. Tự viết

Viết lịch sử duyệt web: `visit` mở trang mới, `back` và `forward` di chuyển. Mở trang mới thì mất phần `forward`. Không đi tiếp được thì giữ nguyên trang hiện tại.

```java title="BrowserHistory.java"
import java.util.ArrayDeque;
import java.util.Deque;

public class BrowserHistory {
    private final Deque<String> back = new ArrayDeque<>();
    private final Deque<String> forward = new ArrayDeque<>();
    private String current;

    BrowserHistory(String home) { current = home; }

    void visit(String url) { }                      // TODO
    String back() { return current; }               // TODO
    String forward() { return current; }            // TODO

    public static void main(String[] args) {
        BrowserHistory h = new BrowserHistory("home");
        h.visit("a");
        h.visit("b");
        check("lùi một trang", "a", h.back());
        check("lùi về đầu", "home", h.back());
        check("hết trang để lùi", "home", h.back());
        check("tiến một trang", "a", h.forward());
        h.visit("c");
        check("mở trang mới thì mất phần tiến", "c", h.forward());
        check("lùi về trang trước c", "a", h.back());
        check("tiến lại c", "c", h.forward());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Hai ngăn xếp: một cho các trang phía sau, một cho các trang phía trước.
</details>

<details>
<summary>Lời giải</summary>

Chức năng hoàn tác và làm lại (undo/redo) trong trình soạn thảo cũng dùng đúng hai ngăn xếp như vậy.

```java
void visit(String url) {
    back.push(current);
    current = url;
    forward.clear();
}
String back() {
    if (!back.isEmpty()) {
        forward.push(current);
        current = back.pop();
    }
    return current;
}
String forward() {
    if (!forward.isEmpty()) {
        back.push(current);
        current = forward.pop();
    }
    return current;
}
```
</details>

## Tóm tắt 30 giây

> `Queue` có hai nhóm method: `add`/`remove`/`element` ném exception khi lỗi, còn `offer`/`poll`/`peek` trả về `false` hoặc `null`. `Deque` thêm và lấy được ở hai đầu, dùng làm cả queue lẫn stack, và `ArrayDeque` là lựa chọn mặc định. Không dùng class `Stack` vì nó đồng bộ không cần thiết và kế thừa `Vector` nên chèn được vào giữa. `PriorityQueue` là binary heap: `poll` luôn trả về phần tử nhỏ nhất, nhưng duyệt thì không ra thứ tự sắp xếp.

## Nguồn tham khảo

- [Jenkov: Java Queue](https://jenkov.com/tutorials/java-collections/queue.html)
- [Jenkov: Java Deque](https://jenkov.com/tutorials/java-collections/deque.html)
- [Jenkov: Java Stack](https://jenkov.com/tutorials/java-collections/stack.html)
