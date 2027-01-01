---
title: "Set: HashSet, LinkedHashSet, TreeSet"
sidebar_label: Set
description: HashSet thực chất là HashMap, LinkedHashSet giữ thứ tự, TreeSet và NavigableSet, bẫy phần tử bị sửa sau khi thêm, TreeSet dùng compareTo thay cho equals.
tags: [collections]
---

## Câu hỏi tự hỏi

- `HashSet` làm sao biết một phần tử đã tồn tại?
- `HashSet`, `LinkedHashSet`, `TreeSet` khác nhau thế nào?
- Sửa một object sau khi đã thêm vào `HashSet` thì chuyện gì xảy ra?
- Tại sao `TreeSet` có thể coi hai object là trùng dù `equals` trả về `false`?

## HashSet thực chất là một HashMap

Mở mã nguồn `HashSet` ra, bạn sẽ thấy nó chỉ là một lớp bọc quanh `HashMap`:

```java
public class HashSet<E> ... {
    private transient HashMap<E, Object> map;
    private static final Object PRESENT = new Object();

    public boolean add(E e) {
        return map.put(e, PRESENT) == null;   // phần tử là KEY, value là một object giả dùng chung
    }
}
```

Vì vậy mọi tính chất của `HashSet` đến từ `HashMap`: thêm, xóa, kiểm tra O(1) trung bình, **không đảm bảo thứ tự**, cho phép **một** phần tử `null`, và xác định "trùng" bằng **`hashCode()` rồi `equals()`**. Cách `HashMap` hoạt động bên trong được giải thích ở bài tiếp theo.

## So sánh 3 loại Set

| | `HashSet` | `LinkedHashSet` | `TreeSet` |
|---|---|---|---|
| Cấu trúc bên trong | `HashMap` | `LinkedHashMap` (thêm danh sách liên kết đôi) | Cây đỏ đen (`TreeMap`) |
| Thứ tự khi duyệt | Không xác định | **Thứ tự thêm vào** | **Được sắp xếp** |
| `add` / `contains` | O(1) | O(1) | O(log n) |
| Phần tử `null` | Cho 1 | Cho 1 | **Không** (ném NPE khi so sánh) |
| Xác định trùng bằng | `hashCode` + `equals` | `hashCode` + `equals` | **`compareTo`** / `Comparator` |

## TreeSet và NavigableSet

`TreeSet` cài đặt `NavigableSet`, cho phép tìm kiếm theo **khoảng** và tìm phần tử **gần nhất**, việc mà `HashSet` không làm được:

| Method | Trả về |
|---|---|
| `first()` / `last()` | Phần tử nhỏ nhất / lớn nhất |
| `floor(x)` / `ceiling(x)` | Lớn nhất nhưng ≤ x / nhỏ nhất nhưng ≥ x |
| `lower(x)` / `higher(x)` | Lớn nhất nhưng < x / nhỏ nhất nhưng > x |
| `headSet(x)` / `tailSet(x)` / `subSet(a, b)` | View của một đoạn |
| `pollFirst()` / `pollLast()` | Lấy ra và xóa phần tử nhỏ nhất / lớn nhất |
| `descendingSet()` | View theo thứ tự ngược |

```java title="SetDemo.java"
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

public class SetDemo {
    static class Tag {
        String name;
        Tag(String name) { this.name = name; }
        @Override public boolean equals(Object o) { return o instanceof Tag t && Objects.equals(name, t.name); }
        @Override public int hashCode() { return Objects.hash(name); }
    }

    public static void main(String[] args) {
        List<String> input = List.of("chuối", "táo", "xoài", "táo", "bơ");
        System.out.println(new HashSet<>(input));        // không đảm bảo thứ tự
        System.out.println(new LinkedHashSet<>(input));  // [chuối, táo, xoài, bơ]: thứ tự thêm vào
        System.out.println(new TreeSet<>(input));        // [bơ, chuối, táo, xoài]: đã sắp xếp

        TreeSet<Integer> prices = new TreeSet<>(List.of(100, 250, 400, 800));
        System.out.println(prices.ceiling(300));         // 400: mức giá thấp nhất từ 300 trở lên
        System.out.println(prices.floor(300));           // 250
        System.out.println(prices.headSet(400));         // [100, 250]

        // Bẫy 1: sửa field tham gia hashCode sau khi đã thêm vào HashSet
        Set<Tag> tags = new HashSet<>();
        Tag java = new Tag("java");
        tags.add(java);
        java.name = "kotlin";                            // hashCode đổi, nhưng phần tử vẫn nằm ở bucket cũ
        System.out.println(tags.contains(java));         // false: tìm sai bucket
        System.out.println(tags.size());                 // 1: phần tử vẫn còn đó nhưng "lạc"

        // Bẫy 2: TreeSet dùng compareTo, HashSet dùng equals
        BigDecimal a = new BigDecimal("1.0");
        BigDecimal b = new BigDecimal("1.00");
        System.out.println(a.equals(b));                 // false: khác scale
        System.out.println(a.compareTo(b));              // 0: bằng nhau về giá trị
        System.out.println(new HashSet<>(List.of(a, b)).size()); // 2
        System.out.println(new TreeSet<>(List.of(a, b)).size()); // 1
    }
}
```

:::caution[Bẫy thường gặp]
- **Không sửa field tham gia `hashCode`/`equals` của object khi nó đang nằm trong `HashSet` hoặc làm key của `HashMap`.** Phần tử sẽ bị "lạc" ở bucket cũ: `contains` trả về `false`, `remove` không xóa được, gây rò rỉ bộ nhớ. Tốt nhất dùng object immutable (như `String`, `record`) làm phần tử của set và key của map.
- **`TreeSet` coi hai phần tử là trùng khi `compareTo` trả về 0**, kể cả khi `equals` trả về `false`. Nếu `compareTo` không nhất quán với `equals` (ví dụ `BigDecimal`, hoặc Comparator chỉ so sánh theo một field), `TreeSet` sẽ âm thầm bỏ bớt phần tử.
:::

## Tự kiểm tra

<details>
<summary>Comparator sắp xếp nhân viên chỉ theo lương. Thêm hai nhân viên khác nhau nhưng cùng lương vào TreeSet dùng comparator đó thì sao?</summary>

Chỉ giữ lại một người, vì comparator trả về 0 và `TreeSet` coi hai người là trùng. Cách sửa: thêm tiêu chí phụ để phân biệt, ví dụ `Comparator.comparing(Employee::salary).thenComparing(Employee::id)`.
</details>

<details>
<summary>Muốn loại bỏ phần tử trùng trong một List nhưng vẫn giữ thứ tự ban đầu, dùng gì?</summary>

`new ArrayList<>(new LinkedHashSet<>(list))`, hoặc `list.stream().distinct().toList()`. Cả hai đều giữ thứ tự xuất hiện đầu tiên.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="SetPredict.java"
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class SetPredict {
    public static void main(String[] args) {
        Set<String> linked = new LinkedHashSet<>();
        System.out.println(linked.add("b") + " " + linked.add("a") + " " + linked.add("b")); // (1)
        System.out.println(linked);                                        // (2)
        TreeSet<String> tree = new TreeSet<>(List.of("b", "A", "a", "10", "9"));
        System.out.println(tree);                                          // (3)
        System.out.println(tree.first() + " " + tree.higher("a"));         // (4)
        TreeSet<String> noCase = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        noCase.addAll(List.of("Java", "JAVA", "go"));
        System.out.println(noCase + " " + noCase.contains("jAvA"));        // (5)
        System.out.println(new HashSet<>(List.of(1, 2)).equals(new TreeSet<>(List.of(2, 1)))); // (6)
        Set<Object> mixed = new HashSet<>(List.of(1, 1L, "1"));
        System.out.println(mixed.size());                                  // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
true true false
[b, a]
[10, 9, A, a, b]
10 b
[go, Java] true
true
3
```

- (1) `add` trả về `false` khi phần tử đã có. (2) Thêm lại không đổi thứ tự.
- (3) Chuỗi xếp theo mã ký tự: số, rồi chữ hoa, rồi chữ thường. `"10"` đứng trước `"9"`.
- (4) `higher` tìm phần tử lớn hơn **hẳn**.
- (5) `TreeSet` coi trùng khi comparator trả về 0, nên `JAVA` bị bỏ và `contains` cũng không phân biệt hoa thường.
- (6) Hai set bằng nhau khi cùng phần tử, không quan tâm loại hay thứ tự.
- (7) `1`, `1L` và `"1"` khác kiểu nên `equals` là `false`.
</details>

### 2. Sửa lỗi

Bảng điểm phải có 3 người nhưng chỉ còn 2. Sửa comparator.

```java title="ScoreBoard.java"
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;

public class ScoreBoard {
    record Player(int id, String name, int score) { }

    public static void main(String[] args) {
        Comparator<Player> order = Comparator.comparingInt(Player::score).reversed()
                .thenComparing(Player::name);
        TreeSet<Player> board = new TreeSet<>(order);
        board.addAll(List.of(
                new Player(1, "An", 90),
                new Player(2, "An", 90),
                new Player(3, "Chi", 95)));
        System.out.println(board.size() + " người (mong đợi 3)");
    }
}
```

<details>
<summary>Lời giải</summary>

Hai người tên An cùng 90 điểm nên comparator trả về 0, và `TreeSet` coi là một. Luôn kết thúc comparator dùng cho `TreeSet`/`TreeMap` bằng một trường duy nhất như `id`.

```java
.thenComparing(Player::name)
.thenComparingInt(Player::id);      // tiêu chí cuối phải là duy nhất
```
</details>

### 3. Tự viết

Viết `union`, `intersection`, `difference`. Không được sửa hai set đầu vào, và giữ thứ tự của set thứ nhất.

```java title="SetOps.java"
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public class SetOps {
    static <T> Set<T> union(Set<T> a, Set<T> b) { return Set.of(); }          // TODO
    static <T> Set<T> intersection(Set<T> a, Set<T> b) { return Set.of(); }   // TODO
    static <T> Set<T> difference(Set<T> a, Set<T> b) { return Set.of(); }     // TODO

    public static void main(String[] args) {
        Set<String> oldRoles = new LinkedHashSet<>(List.of("xem", "sửa", "xóa"));
        Set<String> newRoles = new LinkedHashSet<>(List.of("sửa", "duyệt", "xem"));
        check("hợp", "[xem, sửa, xóa, duyệt]", union(oldRoles, newRoles).toString());
        check("giao", "[xem, sửa]", intersection(oldRoles, newRoles).toString());
        check("quyền bị gỡ", "[xóa]", difference(oldRoles, newRoles).toString());
        check("quyền được thêm", "[duyệt]", difference(newRoles, oldRoles).toString());
        check("set đầu vào không đổi", "[xem, sửa, xóa]", oldRoles.toString());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Chép set thứ nhất ra `LinkedHashSet`, rồi dùng `addAll`, `retainAll`, `removeAll`.
</details>

<details>
<summary>Lời giải</summary>

So sánh danh sách cũ và mới để biết cần thêm gì, xóa gì là việc rất hay gặp, ví dụ khi cập nhật quyền hoặc tag.

```java
static <T> Set<T> union(Set<T> a, Set<T> b) {
    Set<T> result = new LinkedHashSet<>(a);
    result.addAll(b);
    return result;
}
static <T> Set<T> intersection(Set<T> a, Set<T> b) {
    Set<T> result = new LinkedHashSet<>(a);
    result.retainAll(b);
    return result;
}
static <T> Set<T> difference(Set<T> a, Set<T> b) {
    Set<T> result = new LinkedHashSet<>(a);
    result.removeAll(b);
    return result;
}
```
</details>

## Tóm tắt 30 giây

> `HashSet` thực chất là `HashMap` với phần tử làm key, nên thao tác O(1), không có thứ tự, và xác định trùng bằng `hashCode` rồi `equals`. `LinkedHashSet` giữ thứ tự thêm vào. `TreeSet` là cây đỏ đen, luôn được sắp xếp, thao tác O(log n), có các method tìm theo khoảng như `floor` và `ceiling`, và xác định trùng bằng `compareTo`. Không sửa field tham gia `hashCode` khi object đang nằm trong set.

## Nguồn tham khảo

- [Jenkov: Java Set](https://jenkov.com/tutorials/java-collections/set.html)
- [Jenkov: Java SortedSet](https://jenkov.com/tutorials/java-collections/sortedset.html)
- [Jenkov: Java NavigableSet](https://jenkov.com/tutorials/java-collections/navigableset.html)
