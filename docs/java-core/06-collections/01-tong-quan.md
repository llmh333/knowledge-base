---
title: Tổng quan Collections Framework
sidebar_label: Tổng quan
description: Sơ đồ các interface, chọn collection nào, độ phức tạp, Iterable và Iterator, fail-fast và fail-safe, collection immutable và unmodifiable view.
tags: [collections]
---

## Câu hỏi tự hỏi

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
| Dùng từ nhiều thread | `ConcurrentHashMap`, `CopyOnWriteArrayList`... | Xem phần Concurrency |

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

## Thực hành

### 1. Đoán kết quả



```java title="CollectionPredict.java"
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

public class CollectionPredict {
    static String tryIt(Runnable r) {
        try {
            r.run();
            return "được";
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) {
        List<Integer> src = new ArrayList<>(List.of(1, 2, 3, 4));
        Iterator<Integer> it = src.iterator();
        it.next();
        it.remove();
        System.out.println(src);                                             // (1)
        System.out.println(tryIt(it::remove));                               // (2)
        System.out.println(tryIt(() -> Set.of(1, 1)));                       // (3)
        System.out.println(List.copyOf(List.of(1)) == List.copyOf(List.of(1))); // (4)
        Collection<Integer> nested = Collections.unmodifiableList(src);
        src.removeAll(List.of(2, 3));
        System.out.println(nested);                                          // (5)
        List<List<Integer>> deep = List.of(new ArrayList<>(List.of(1)));
        deep.get(0).add(9);
        System.out.println(deep);                                            // (6)
        List<Integer> one = List.of(7);
        System.out.println(List.copyOf(one) == one);                         // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[2, 3, 4]
IllegalStateException
IllegalArgumentException
false
[4]
[[1, 9]]
true
```

- (1) `iterator.remove()` xóa phần tử vừa lấy bằng `next()`.
- (2) Gọi lần hai mà chưa `next()` thì không biết xóa phần tử nào.
- (3) `Set.of` từ chối phần tử trùng thay vì bỏ qua âm thầm.
- (4) Hai lời gọi `List.of(1)` tạo hai object. (7) `List.copyOf` một list đã immutable thì trả về chính nó, không tốn công chép.
- (5) View phản ánh mọi thay đổi của list gốc.
- (6) Immutable chỉ ở lớp ngoài. Phần tử bên trong vẫn sửa được nếu bản thân nó mutable.
</details>

### 2. Sửa lỗi

Method này chạy tốt khi test nhưng lỗi khi bên gọi truyền `List.of(...)`. Ngoài ra nó còn sửa dữ liệu của bên gọi. Sửa cả hai.

```java title="SortedCopy.java"
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class SortedCopy {
    static List<Integer> topTwo(List<Integer> scores) {
        Collections.sort(scores, Collections.reverseOrder());
        return scores.subList(0, 2);
    }

    public static void main(String[] args) {
        List<Integer> mine = new ArrayList<>(List.of(5, 9, 7));
        System.out.println(topTwo(mine) + ", list của tôi: " + mine + " (mong đợi [5, 9, 7])");
        System.out.println(topTwo(List.of(1, 3, 2)));
    }
}
```

<details>
<summary>Lời giải</summary>

Không nên giả định tham số sửa được, cũng không nên sửa nó nếu tên method không nói vậy. Chép trước rồi làm trên bản chép.

`List.copyOf` ở dòng cuối giúp kết quả không giữ cả danh sách lớn phía sau, vì `subList` chỉ là view.

```java
List<Integer> copy = new ArrayList<>(scores);
copy.sort(Collections.reverseOrder());
return List.copyOf(copy.subList(0, 2));
```
</details>

### 3. Tự viết

Viết `chunks(list, size)`: dùng được trong for-each, mỗi vòng cho ra một nhóm tối đa `size` phần tử. Hữu ích khi cần ghi database theo lô.

```java title="ChunksDemo.java"
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.NoSuchElementException;

public class ChunksDemo {
    static <T> Iterable<List<T>> chunks(List<T> list, int size) {
        return () -> new Iterator<>() {
            private int from = 0;

            @Override public boolean hasNext() { return false; }     // TODO
            @Override public List<T> next() { return null; }         // TODO
        };
    }

    static <T> List<List<T>> collect(Iterable<List<T>> it) {
        List<List<T>> result = new ArrayList<>();
        for (List<T> c : it) result.add(c);
        return result;
    }

    static String nextWhenDone() {
        try {
            chunks(List.of(), 2).iterator().next();
            return "không lỗi";
        } catch (NoSuchElementException e) {
            return "NoSuchElementException";
        }
    }

    public static void main(String[] args) {
        List<Integer> nums = List.of(1, 2, 3, 4, 5);
        check("lẻ", List.of(List.of(1, 2), List.of(3, 4), List.of(5)), collect(chunks(nums, 2)));
        check("vừa khít", List.of(nums), collect(chunks(nums, 5)));
        check("nhóm lớn hơn list", List.of(nums), collect(chunks(nums, 100)));
        Iterable<List<Integer>> twice = chunks(nums, 3);
        collect(twice);
        check("duyệt lại lần hai", 2, collect(twice).size());
        check("next khi đã hết", "NoSuchElementException", nextWhenDone());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `from` nhớ vị trí hiện tại. Cuối nhóm là `min(from + size, list.size())`.
- Theo hợp đồng của `Iterator`, gọi `next()` khi đã hết phải ném `NoSuchElementException`.
</details>

<details>
<summary>Lời giải</summary>

`Iterable` là functional interface nên viết được bằng lambda. Mỗi lần for-each gọi lambda tạo một iterator mới, nhờ vậy duyệt lại được nhiều lần.

```java
@Override public boolean hasNext() { return from < list.size(); }
@Override public List<T> next() {
    if (!hasNext()) throw new NoSuchElementException();
    int to = Math.min(from + size, list.size());
    List<T> chunk = list.subList(from, to);
    from = to;
    return chunk;
}
```
</details>

## Tóm tắt 30 giây

> Collections Framework có hai nhánh: `Collection` (gồm `List`, `Set`, `Queue`) và `Map`. Mặc định dùng `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`. Cần thứ tự thêm vào thì dùng bản `Linked`, cần sắp xếp thì dùng bản `Tree`. Iterator của các collection thường là fail-fast và ném `ConcurrentModificationException` khi bị sửa ngoài iterator. `List.of` tạo collection immutable thật sự, không cho `null`, còn `Collections.unmodifiableList` chỉ là view chỉ đọc và vẫn thay đổi theo nguồn.

## Nguồn tham khảo

- [Jenkov: Java Collections - Overview](https://jenkov.com/tutorials/java-collections/overview.html)
- [Jenkov: Java Collection](https://jenkov.com/tutorials/java-collections/collection.html)
- [Jenkov: Java Iterable](https://jenkov.com/tutorials/java-collections/iterable.html)
- [Jenkov: Java Iterator](https://jenkov.com/tutorials/java-collections/iterator.html)
- [Jenkov: Java Generic Collections](https://jenkov.com/tutorials/java-collections/generic-collections.html)
