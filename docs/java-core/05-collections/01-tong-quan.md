---
title: Tổng quan Collections Framework
sidebar_label: Tổng quan
description: Sơ đồ các interface, chọn collection nào, độ phức tạp, Iterable và Iterator, fail-fast và fail-safe, collection immutable và unmodifiable view.
tags: [collections, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Collections Framework gồm những interface chính nào? `Map` có phải là `Collection` không?
- Fail-fast và fail-safe iterator khác nhau thế nào?
- `List.of(...)`, `Collections.unmodifiableList(...)` và `Arrays.asList(...)` khác nhau thế nào?
- `Collection` và `Collections` khác nhau thế nào?

## Sơ đồ các interface

```mermaid
flowchart TB
  It[Iterable] --> Co[Collection]
  Co --> L[List<br/>có thứ tự, cho trùng]
  Co --> S[Set<br/>không trùng]
  Co --> Q[Queue<br/>hàng đợi]
  S --> SS[SortedSet / NavigableSet]
  Q --> D[Deque<br/>hàng đợi hai đầu]
  L -.- AL[ArrayList, LinkedList]
  S -.- HS[HashSet, LinkedHashSet]
  SS -.- TS[TreeSet]
  D -.- AD[ArrayDeque, LinkedList]
  Q -.- PQ[PriorityQueue]

  M[Map<br/>cặp key-value] --> SM[SortedMap / NavigableMap]
  M -.- HM[HashMap, LinkedHashMap]
  SM -.- TM[TreeMap]
```

`Map` **không** kế thừa `Collection`, vì nó lưu **cặp** key-value chứ không phải từng phần tử đơn lẻ. Nhưng `Map` cung cấp ba "góc nhìn" dạng collection: `keySet()`, `values()`, `entrySet()`.

`Collection` là **interface** gốc. `Collections` (có chữ **s**) là **class tiện ích** chứa các method static như `sort`, `unmodifiableList`, `emptyList`, `frequency`.

## Chọn collection nào?

| Nhu cầu | Chọn | Ghi chú |
|---|---|---|
| Danh sách có thứ tự, truy cập theo chỉ số | `ArrayList` | Lựa chọn mặc định cho list |
| Không cho trùng, không cần thứ tự | `HashSet` | |
| Không cho trùng, giữ thứ tự thêm vào | `LinkedHashSet` | |
| Không cho trùng, luôn được sắp xếp | `TreeSet` | |
| Tra cứu theo key | `HashMap` | Lựa chọn mặc định cho map |
| Map giữ thứ tự thêm vào, hoặc làm LRU cache | `LinkedHashMap` | |
| Map sắp xếp theo key, tìm theo khoảng | `TreeMap` | |
| Stack hoặc queue | `ArrayDeque` | Không dùng `Stack`, hạn chế `LinkedList` |
| Lấy phần tử ưu tiên cao nhất | `PriorityQueue` | |
| Dùng từ nhiều thread | `ConcurrentHashMap`, `CopyOnWriteArrayList`... | Xem giai đoạn Concurrency |

### Độ phức tạp cần nhớ

| | `get(i)` | `add` cuối | `add`/`remove` giữa | `contains` |
|---|---|---|---|---|
| `ArrayList` | O(1) | O(1) khấu hao | O(n) | O(n) |
| `LinkedList` | O(n) | O(1) | O(1) nếu đã có vị trí, nhưng tìm vị trí mất O(n) | O(n) |
| `HashSet` / `HashMap` | | O(1) trung bình | O(1) | O(1) trung bình |
| `TreeSet` / `TreeMap` | | O(log n) | O(log n) | O(log n) |

## Iterable và Iterator

Mọi `Collection` đều là `Iterable`, nên đều dùng được trong vòng for-each. Vòng for-each thực chất được biên dịch thành:

```java
for (Iterator<String> it = list.iterator(); it.hasNext(); ) {
    String s = it.next();
    ...
}
```

`Iterator` có ba method chính: `hasNext()`, `next()`, và `remove()` (xóa phần tử vừa trả về bởi `next()`). Đây là cách **duy nhất an toàn** để xóa phần tử trong lúc duyệt, ngoài `removeIf`.

### Fail-fast và fail-safe

| | Fail-fast | Fail-safe (weakly consistent) |
|---|---|---|
| Collection | `ArrayList`, `HashMap`, `HashSet`... | `ConcurrentHashMap`, `CopyOnWriteArrayList` |
| Bị sửa trong lúc duyệt | Ném `ConcurrentModificationException` | Không ném lỗi |
| Cơ chế | So sánh bộ đếm sửa đổi `modCount` | Duyệt trên bản chụp, hoặc chấp nhận thấy hoặc không thấy thay đổi mới |

Fail-fast chỉ là cơ chế **cố gắng** phát hiện lỗi, không được đảm bảo 100%. Đừng viết code dựa vào việc nó có ném exception hay không.

## Collection immutable và unmodifiable view

```java title="ImmutableCollectionsDemo.java"
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class ImmutableCollectionsDemo {
    public static void main(String[] args) {
        List<String> source = new ArrayList<>(List.of("a", "b"));

        List<String> view = Collections.unmodifiableList(source); // chỉ là "cửa sổ" chỉ đọc nhìn vào source
        List<String> copy = List.copyOf(source);                  // bản sao immutable thật sự
        List<String> fixed = Arrays.asList("x", "y");             // cố định kích thước, nhưng set() được

        source.add("c");
        System.out.println(view);   // [a, b, c]: view thấy thay đổi của source
        System.out.println(copy);   // [a, b]: bản sao không bị ảnh hưởng

        fixed.set(0, "z");          // OK
        System.out.println(fixed);  // [z, y]

        try {
            view.add("d");
        } catch (UnsupportedOperationException e) {
            System.out.println("view: không sửa được");
        }
        try {
            List.of("a", null);     // List.of / Set.of / Map.of không chấp nhận null
        } catch (NullPointerException e) {
            System.out.println("List.of: không cho phép null");
        }
    }
}
```

| | Thêm/xóa | `set()` | Cho phép `null` | Thay đổi theo nguồn |
|---|---|---|---|---|
| `List.of(...)` / `List.copyOf(...)` | ❌ | ❌ | ❌ | Không có nguồn |
| `Collections.unmodifiableList(x)` | ❌ | ❌ | ✅ | **Có** (chỉ là view) |
| `Arrays.asList(...)` | ❌ | ✅ | ✅ | Ghi xuyên xuống mảng gốc |
| `stream.toList()` (Java 16+) | ❌ | ❌ | ✅ | Không |

:::tip[Áp dụng thực tế]
Khi trả collection ra khỏi một class (getter), trả về `List.copyOf(...)` hoặc một unmodifiable view, để bên ngoài không sửa được trạng thái bên trong. Xem lại bài Tính đóng gói.
:::

## Tự kiểm tra

<details>
<summary>Tại sao Map không kế thừa Collection?</summary>

`Collection` làm việc với từng phần tử: `add(E e)`, `contains(Object o)`. `Map` làm việc với cặp key-value: `put(K, V)`, `get(K)`. Hai mô hình này không khớp nhau, nên `Map` là một nhánh riêng và chỉ đưa ra các view `keySet()`, `values()`, `entrySet()`.
</details>

<details>
<summary>Một method nhận List&lt;String&gt; và gọi add(). Bên gọi truyền vào List.of("a"). Chuyện gì xảy ra?</summary>

Lúc chạy ném `UnsupportedOperationException`. Kiểu `List` không cho biết list có sửa được hay không. Vì vậy method nên ghi rõ trong tài liệu là nó có sửa list hay không, hoặc tự tạo bản sao `new ArrayList<>(input)` trước khi sửa.
</details>

## Tóm tắt 30 giây

> Collections Framework có hai nhánh: `Collection` (gồm `List`, `Set`, `Queue`) và `Map`. Mặc định dùng `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`. Cần thứ tự thêm vào thì dùng bản `Linked`, cần sắp xếp thì dùng bản `Tree`. Iterator của các collection thường là fail-fast và ném `ConcurrentModificationException` khi bị sửa ngoài iterator. `List.of` tạo collection immutable thật sự, không cho `null`, còn `Collections.unmodifiableList` chỉ là view chỉ đọc và vẫn thay đổi theo nguồn.

## Nguồn tham khảo

- [Jenkov: Java Collections - Overview](https://jenkov.com/tutorials/java-collections/overview.html)
- [Jenkov: Java Collection](https://jenkov.com/tutorials/java-collections/collection.html)
- [Jenkov: Java Iterable](https://jenkov.com/tutorials/java-collections/iterable.html)
- [Jenkov: Java Iterator](https://jenkov.com/tutorials/java-collections/iterator.html)
- [Jenkov: Java Generic Collections](https://jenkov.com/tutorials/java-collections/generic-collections.html)
