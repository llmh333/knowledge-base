---
title: "Sắp xếp: Comparable và Comparator"
sidebar_label: Comparable và Comparator
description: Thứ tự tự nhiên với Comparable, nhiều cách sắp xếp với Comparator, Comparator.comparing và thenComparing, bẫy trừ số bị tràn, TimSort ổn định, lớp tiện ích Collections.
tags: [collections]
---

## Câu hỏi tự hỏi

- `Comparable` và `Comparator` khác nhau thế nào?
- Viết `compareTo` bằng `return this.age - other.age;` có vấn đề gì?
- Sắp xếp theo nhiều tiêu chí như thế nào?
- `Collections.sort` dùng thuật toán gì? Có ổn định không?

## Comparable: thứ tự tự nhiên

Class cài đặt `Comparable<T>` để định nghĩa **một** cách sắp xếp mặc định cho chính nó: `String` theo từ điển, `Integer` theo giá trị, `LocalDate` theo thời gian.

```java
public interface Comparable<T> {
    int compareTo(T other);  // âm: this đứng trước, 0: bằng nhau, dương: this đứng sau
}
```

## Comparator: cách sắp xếp từ bên ngoài

`Comparator<T>` là một object riêng, định nghĩa **cách sắp xếp khác** mà không phải sửa class. Có thể có bao nhiêu comparator tùy ý cho cùng một class, và dùng được cả với class bạn không sửa được.

| | `Comparable` | `Comparator` |
|---|---|---|
| Package | `java.lang` | `java.util` |
| Method | `compareTo(T other)` | `compare(T a, T b)` |
| Nằm ở đâu | Trong chính class đó | Object riêng bên ngoài |
| Số cách sắp xếp | Một (thứ tự tự nhiên) | Bao nhiêu cũng được |
| Dùng khi | Có một thứ tự hiển nhiên | Nhiều cách sắp xếp, hoặc không sửa được class |

## Comparator hiện đại (Java 8+)

```java title="SortingDemo.java"
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class SortingDemo {
    record Employee(String name, String dept, int salary, Integer age) implements Comparable<Employee> {
        @Override
        public int compareTo(Employee other) {
            return name.compareTo(other.name);        // thứ tự tự nhiên: theo tên
        }
    }

    public static void main(String[] args) {
        List<Employee> list = new ArrayList<>(List.of(
                new Employee("Châu", "IT", 2000, 30),
                new Employee("An", "HR", 1500, null),
                new Employee("Bình", "IT", 2500, 25),
                new Employee("Dũng", "HR", 1500, 28)));

        Collections.sort(list);                        // dùng compareTo
        System.out.println(names(list));               // [An, Bình, Châu, Dũng]

        // Nhiều tiêu chí: phòng ban tăng dần, rồi lương giảm dần, rồi tên
        list.sort(Comparator.comparing(Employee::dept)
                .thenComparing(Employee::salary, Comparator.reverseOrder())
                .thenComparing(Employee::name));
        System.out.println(names(list));               // [An, Dũng, Bình, Châu]

        // Field có thể null: đưa null xuống cuối thay vì ném NullPointerException
        list.sort(Comparator.comparing(Employee::age, Comparator.nullsLast(Comparator.naturalOrder())));
        System.out.println(names(list));               // [Bình, Dũng, Châu, An]

        // Bẫy: so sánh bằng phép trừ bị tràn số
        Comparator<Integer> bySubtraction = (a, b) -> a - b;
        System.out.println(bySubtraction.compare(Integer.MIN_VALUE, 1)); // dương!? MIN_VALUE "lớn hơn" 1
        System.out.println(Integer.compare(Integer.MIN_VALUE, 1));       // -1: đúng

        int[] arr = {5, 2, 9};
        Arrays.sort(arr);                              // mảng primitive
        System.out.println(Arrays.toString(arr));
    }

    static List<String> names(List<Employee> list) {
        return list.stream().map(Employee::name).toList();
    }
}
```

Các method hay dùng của `Comparator`:

| Method | Công dụng |
|---|---|
| `Comparator.comparing(keyExtractor)` | So sánh theo một thuộc tính |
| `comparingInt` / `comparingLong` / `comparingDouble` | Như trên nhưng tránh boxing |
| `.thenComparing(...)` | Tiêu chí phụ khi tiêu chí trước bằng nhau |
| `.reversed()` | Đảo ngược toàn bộ comparator |
| `Comparator.reverseOrder()` / `naturalOrder()` | Thứ tự tự nhiên đảo ngược / bình thường |
| `Comparator.nullsFirst(...)` / `nullsLast(...)` | Xử lý giá trị `null` |

:::caution[Bẫy thường gặp]
- **Đừng so sánh bằng phép trừ** (`a.age - b.age`): với số âm lớn hoặc dương lớn, phép trừ bị tràn và đổi dấu, khiến kết quả sắp xếp sai. Dùng `Integer.compare(a, b)` hoặc `Comparator.comparingInt(...)`.
- **`.reversed()` đảo ngược toàn bộ chuỗi phía trước nó**, không chỉ tiêu chí cuối cùng. `comparing(A).thenComparing(B).reversed()` đảo cả A lẫn B. Muốn chỉ đảo B thì viết `thenComparing(B, Comparator.reverseOrder())`.
- **`compareTo` nên nhất quán với `equals`**: `compareTo` trả về 0 khi và chỉ khi `equals` là `true`. Nếu không, `TreeSet` và `TreeMap` sẽ hoạt động khác với `HashSet` và `HashMap` (xem bài Set).
:::

## Thuật toán sắp xếp bên dưới

- `List.sort` / `Collections.sort` / `Arrays.sort` cho **object**: dùng **TimSort** (kết hợp merge sort và insertion sort), O(n log n), và **ổn định** (stable): hai phần tử bằng nhau giữ nguyên thứ tự ban đầu. Nhờ tính ổn định, ta có thể sắp xếp nhiều lần theo các tiêu chí khác nhau.
- `Arrays.sort` cho **mảng primitive**: dùng **Dual-Pivot Quicksort**. Không cần ổn định, vì hai số bằng nhau thì không phân biệt được.

## Lớp tiện ích `Collections`

| Method | Công dụng |
|---|---|
| `sort`, `reverse`, `shuffle`, `swap` | Sắp xếp, đảo ngược, xáo trộn, đổi chỗ |
| `min`, `max`, `frequency` | Nhỏ nhất, lớn nhất, đếm số lần xuất hiện |
| `binarySearch` | Tìm nhị phân trong list **đã sắp xếp** |
| `unmodifiableList/Set/Map` | View chỉ đọc |
| `synchronizedList/Map` | Bọc đồng bộ (thường nên dùng collection trong `java.util.concurrent`) |
| `emptyList()`, `singletonList(x)`, `nCopies(n, x)` | Collection immutable đặc biệt |

## Tự kiểm tra

<details>
<summary>Sắp xếp danh sách sinh viên theo điểm giảm dần, cùng điểm thì theo tên tăng dần. Viết comparator thế nào?</summary>

`Comparator.comparingInt(Student::score).reversed().thenComparing(Student::name)`. Ở đây `.reversed()` đặt **trước** `thenComparing` nên chỉ đảo tiêu chí điểm. Cách khác: `Comparator.comparing(Student::score, Comparator.reverseOrder()).thenComparing(Student::name)`.
</details>

<details>
<summary>Tại sao tính ổn định (stable) của thuật toán sắp xếp lại quan trọng?</summary>

Ví dụ một bảng đã được sắp xếp theo tên, người dùng bấm sắp xếp tiếp theo phòng ban. Với thuật toán ổn định, những người cùng phòng ban vẫn giữ thứ tự theo tên. Thuật toán không ổn định sẽ xáo trộn thứ tự đó.
</details>

## Thực hành

### 1. Đoán kết quả

Chỉ ghi lại thứ tự tên ở mỗi dòng.

```java title="OrderPredict.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class OrderPredict {
    record P(String name, int age, String city) { }

    static void show(List<P> data, Comparator<P> c) {
        List<P> copy = new ArrayList<>(data);
        copy.sort(c);
        System.out.println(copy.stream().map(P::name).toList());
    }

    public static void main(String[] args) {
        List<P> data = List.of(new P("D", 30, "HN"), new P("A", 20, "HCM"),
                new P("C", 30, "HCM"), new P("B", 20, "HN"));
        show(data, Comparator.comparing(P::age));                                      // (1)
        show(data, Comparator.comparing(P::age).thenComparing(P::name));               // (2)
        show(data, Comparator.comparing(P::age).thenComparing(P::name).reversed());    // (3)
        show(data, Comparator.comparing(P::age).reversed().thenComparing(P::name));    // (4)
        show(data, Comparator.comparing(P::city, Comparator.comparing(String::length))
                .thenComparing(P::name));                                              // (5)
        show(data, (x, y) -> 0);                                                       // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[A, B, D, C]
[A, B, C, D]
[D, C, B, A]
[C, D, A, B]
[B, D, A, C]
[D, A, C, B]
```

- (1) Thuật toán sắp xếp ổn định: người cùng tuổi giữ thứ tự ban đầu, `A` trước `B`, `D` trước `C`.
- (3) `reversed()` đặt cuối đảo **cả hai** tiêu chí. (4) Đặt sau tiêu chí đầu thì chỉ đảo tuổi.
- (5) So theo độ dài tên thành phố: `HN` trước `HCM`.
- (6) Mọi phần tử "bằng nhau" nên thứ tự không đổi.
</details>

### 2. Sửa lỗi

Chương trình chạy đúng với dữ liệu mẫu, nhưng lỗi khi có sản phẩm chưa đánh giá. Sản phẩm chưa đánh giá phải nằm cuối, các sản phẩm khác xếp điểm cao trước.

```java title="RatingSort.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class RatingSort {
    record Product(String name, Double rating) { }

    public static void main(String[] args) {
        List<Product> products = new ArrayList<>(List.of(
                new Product("bút", 4.5), new Product("vở", null), new Product("thước", 4.9)));
        products.sort(Comparator.comparing(Product::rating).reversed());
        System.out.println(products.stream().map(Product::name).toList() + " (mong đợi [thước, bút, vở])");
    }
}
```

<details>
<summary>Lời giải</summary>

`comparing` gọi `compareTo` trên giá trị `null` nên ném `NullPointerException`.

Nếu viết `nullsLast(naturalOrder())` rồi gọi `.reversed()` ở ngoài, vị trí của null cũng bị đảo và chúng lên đầu. Phải đảo thứ tự **bên trong** `nullsLast`.

```java
products.sort(Comparator.comparing(Product::rating,
        Comparator.nullsLast(Comparator.reverseOrder())));
```
</details>

### 3. Tự viết

Viết `rank`: xếp hạng theo điểm giảm dần, cùng điểm thì cùng hạng và hạng kế tiếp bị nhảy. Ví dụ điểm 90, 80, 80, 70 có hạng 1, 2, 2, 4. Cùng hạng thì xếp theo tên.

```java title="RankingDemo.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class RankingDemo {
    record Player(String name, int score) { }

    /** Trả về các dòng dạng "1. Chi 90". */
    static List<String> rank(List<Player> players) {
        return List.of();    // TODO
    }

    public static void main(String[] args) {
        List<Player> input = List.of(new Player("Bình", 80), new Player("Dũng", 70),
                new Player("An", 80), new Player("Chi", 90));
        check("có đồng hạng", List.of("1. Chi 90", "2. An 80", "2. Bình 80", "4. Dũng 70"), rank(input));
        check("tất cả bằng điểm", List.of("1. A 5", "1. B 5"),
                rank(List.of(new Player("B", 5), new Player("A", 5))));
        check("danh sách rỗng", List.of(), rank(List.of()));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Sắp xếp trước, rồi duyệt một lần. Hạng chỉ đổi khi điểm khác người đứng trước, và hạng mới là `i + 1`.
</details>

<details>
<summary>Lời giải</summary>

Với `comparingInt(Player::score)`, kiểu của tham số được xác định từ method reference nên gọi `.reversed()` được. Viết bằng lambda `p -> p.score()` thì trình biên dịch không suy luận được kiểu khi nối tiếp `.reversed()`.

```java
List<Player> sorted = new ArrayList<>(players);
sorted.sort(Comparator.comparingInt(Player::score).reversed().thenComparing(Player::name));
List<String> lines = new ArrayList<>();
int rank = 0;
for (int i = 0; i < sorted.size(); i++) {
    Player p = sorted.get(i);
    if (i == 0 || p.score() != sorted.get(i - 1).score()) rank = i + 1;
    lines.add(rank + ". " + p.name() + " " + p.score());
}
return lines;
```
</details>

## Tóm tắt 30 giây

> `Comparable` định nghĩa một thứ tự tự nhiên nằm ngay trong class (`compareTo`). `Comparator` là object riêng, cho phép nhiều cách sắp xếp mà không sửa class. Dùng `Comparator.comparing`, `thenComparing`, `reversed`, `nullsLast` để kết hợp tiêu chí. Không so sánh bằng phép trừ vì bị tràn số. Sắp xếp object dùng TimSort, O(n log n) và ổn định. Mảng primitive dùng Dual-Pivot Quicksort.

## Nguồn tham khảo

- [Jenkov: Java Sorting Collections](https://jenkov.com/tutorials/java-collections/sorting.html)
- [Jenkov: Java Comparable](https://jenkov.com/tutorials/java-collections/comparable.html)
- [Jenkov: Java Comparator](https://jenkov.com/tutorials/java-collections/comparator.html)
- [Jenkov: Java Collections Class](https://jenkov.com/tutorials/java-collections/collections.html)
