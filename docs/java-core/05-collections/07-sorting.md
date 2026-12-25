---
title: "Sắp xếp: Comparable và Comparator"
sidebar_label: Comparable và Comparator
description: Thứ tự tự nhiên với Comparable, nhiều cách sắp xếp với Comparator, Comparator.comparing và thenComparing, bẫy trừ số bị tràn, TimSort ổn định, lớp tiện ích Collections.
tags: [collections, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

:::caution[Bẫy phỏng vấn]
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

## Tóm tắt 30 giây

> `Comparable` định nghĩa một thứ tự tự nhiên nằm ngay trong class (`compareTo`). `Comparator` là object riêng, cho phép nhiều cách sắp xếp mà không sửa class. Dùng `Comparator.comparing`, `thenComparing`, `reversed`, `nullsLast` để kết hợp tiêu chí. Không so sánh bằng phép trừ vì bị tràn số. Sắp xếp object dùng TimSort, O(n log n) và ổn định. Mảng primitive dùng Dual-Pivot Quicksort.

## Nguồn tham khảo

- [Jenkov: Java Sorting Collections](https://jenkov.com/tutorials/java-collections/sorting.html)
- [Jenkov: Java Comparable](https://jenkov.com/tutorials/java-collections/comparable.html)
- [Jenkov: Java Comparator](https://jenkov.com/tutorials/java-collections/comparator.html)
- [Jenkov: Java Collections Class](https://jenkov.com/tutorials/java-collections/collections.html)
