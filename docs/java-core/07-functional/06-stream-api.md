---
title: Stream API
description: Pipeline nguồn, thao tác trung gian và thao tác kết thúc, tính lười, map và flatMap, collect với groupingBy và toMap, reduce, Optional, primitive stream, parallel stream và những bẫy hay gặp.
tags: [functional, stream]
---

## Câu hỏi tự hỏi

- Stream khác Collection thế nào?
- Thao tác trung gian (intermediate) và thao tác kết thúc (terminal) khác nhau thế nào? "Stream lười" nghĩa là gì?
- `map` và `flatMap` khác nhau thế nào?
- `Collectors.toMap` bị lỗi gì khi trùng key? Dùng `groupingBy` thế nào?
- Khi nào nên dùng `parallelStream()`?

## Bản chất: Stream là một pipeline xử lý dữ liệu

**Collection** là nơi **lưu trữ** dữ liệu. **Stream** là một **pipeline xử lý** chạy qua dữ liệu đó: không lưu trữ gì, không sửa nguồn, và **chỉ dùng được một lần**.

```mermaid
flowchart LR
  S["Nguồn<br/>list.stream()<br/>Arrays.stream()<br/>Stream.of()"] --> I1["filter"] --> I2["map"] --> I3["sorted"] --> T["Thao tác kết thúc<br/>toList / collect<br/>count / forEach"]
  style T fill:#2e7d32,color:#fff
```

| Loại thao tác | Trả về | Chạy khi nào | Ví dụ |
|---|---|---|---|
| **Trung gian** (intermediate) | Một `Stream` mới | **Không chạy ngay** (lười) | `filter`, `map`, `flatMap`, `distinct`, `sorted`, `limit`, `skip`, `peek` |
| **Kết thúc** (terminal) | Kết quả, hoặc không gì (`void`) | **Kích hoạt** cả pipeline chạy | `toList`, `collect`, `forEach`, `count`, `reduce`, `min`, `max`, `anyMatch`, `findFirst` |

## Tính lười (laziness) và ngắn mạch

Thao tác trung gian chỉ **ghi lại** việc cần làm. Khi có thao tác kết thúc, các phần tử mới được đẩy qua pipeline **từng phần tử một** (đi qua hết các bước rồi mới tới phần tử tiếp theo), chứ không phải xử lý xong cả danh sách ở bước 1 rồi mới sang bước 2.

```java title="StreamLazinessDemo.java"
import java.util.List;
import java.util.stream.Stream;

public class StreamLazinessDemo {
    public static void main(String[] args) {
        Stream<String> pipeline = List.of("an", "bình", "châu", "dũng").stream()
                .filter(s -> { System.out.println("filter " + s); return s.length() > 2; })
                .map(s -> { System.out.println("map " + s); return s.toUpperCase(); });

        System.out.println("Chưa có gì chạy cả, vì chưa có thao tác kết thúc");

        String first = pipeline.findFirst().orElse("không có");  // ngắn mạch: tìm thấy là dừng
        System.out.println("Kết quả: " + first);                  // "dũng" không bao giờ được xử lý

        try {
            pipeline.count();                                     // stream chỉ dùng được MỘT lần
        } catch (IllegalStateException e) {
            System.out.println("Lỗi: " + e.getMessage());
        }
    }
}
```

Kết quả cho thấy `filter an`, `filter bình`, `map bình`, rồi dừng luôn. Các thao tác **ngắn mạch** (`findFirst`, `anyMatch`, `limit`...) không cần duyệt hết dữ liệu, và nhờ vậy còn làm việc được với **stream vô hạn**: `Stream.iterate(1, x -> x * 2).limit(10)`.

## `map` và `flatMap`

- **`map`**: mỗi phần tử biến thành **đúng một** phần tử khác (1 → 1).
- **`flatMap`**: mỗi phần tử biến thành **một stream** (0, 1 hoặc nhiều phần tử), rồi tất cả được **trải phẳng** thành một stream duy nhất (1 → N).

```java
List<List<String>> nested = List.of(List.of("a", "b"), List.of("c"));
nested.stream().map(List::size).toList();             // [2, 1]
nested.stream().flatMap(List::stream).toList();       // [a, b, c]

orders.stream().flatMap(o -> o.items().stream())      // từ danh sách đơn hàng → mọi sản phẩm
```

## collect và Collectors

```java title="CollectorsDemo.java"
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

public class CollectorsDemo {
    record Employee(String name, String dept, long salary) {}

    public static void main(String[] args) {
        List<Employee> emps = List.of(
                new Employee("An", "IT", 2000),
                new Employee("Bình", "IT", 3000),
                new Employee("Châu", "HR", 1500),
                new Employee("Dũng", "HR", 2500),
                new Employee("Hoa", "Sales", 1800));

        // Gom nhóm theo phòng ban
        Map<String, List<String>> namesByDept = emps.stream()
                .collect(Collectors.groupingBy(Employee::dept,
                        Collectors.mapping(Employee::name, Collectors.toList())));
        System.out.println(namesByDept);

        // Đếm và tính trung bình theo nhóm
        Map<String, Long> countByDept = emps.stream()
                .collect(Collectors.groupingBy(Employee::dept, Collectors.counting()));
        Map<String, Double> avgSalary = emps.stream()
                .collect(Collectors.groupingBy(Employee::dept, Collectors.averagingLong(Employee::salary)));
        System.out.println(countByDept + " " + avgSalary);

        // Chia làm hai nhóm theo điều kiện
        Map<Boolean, List<String>> highPaid = emps.stream()
                .collect(Collectors.partitioningBy(e -> e.salary() >= 2000,
                        Collectors.mapping(Employee::name, Collectors.toList())));
        System.out.println(highPaid);

        // toMap: trùng key sẽ ném IllegalStateException, phải truyền hàm gộp
        try {
            emps.stream().collect(Collectors.toMap(Employee::dept, Employee::name));
        } catch (IllegalStateException e) {
            System.out.println("toMap trùng key: " + e.getMessage());
        }
        Map<String, Long> maxSalaryByDept = emps.stream()
                .collect(Collectors.toMap(Employee::dept, Employee::salary, Math::max)); // hàm gộp khi trùng
        System.out.println(maxSalaryByDept);

        Map<String, Employee> byName = emps.stream()
                .collect(Collectors.toMap(Employee::name, Function.identity()));       // tra cứu theo tên
        System.out.println(byName.get("Hoa").dept());

        // joining, reduce, primitive stream
        System.out.println(emps.stream().map(Employee::name).collect(Collectors.joining(", ", "[", "]")));
        long total = emps.stream().mapToLong(Employee::salary).sum();   // không boxing
        long total2 = emps.stream().map(Employee::salary).reduce(0L, Long::sum);
        System.out.println(total + " " + total2);
        System.out.println(IntStream.rangeClosed(1, 5).summaryStatistics());

        // Optional từ max/min/findFirst
        Optional<Employee> richest = emps.stream().max((a, b) -> Long.compare(a.salary(), b.salary()));
        System.out.println(richest.map(Employee::name).orElse("không có ai"));
    }
}
```

### Các Collector hay dùng

| Collector | Kết quả |
|---|---|
| `toList()`, `toSet()` | List, Set |
| `toMap(keyFn, valueFn)` | Map, **ném lỗi khi trùng key** |
| `toMap(keyFn, valueFn, mergeFn)` | Map, gộp giá trị khi trùng key |
| `groupingBy(keyFn)` | `Map<K, List<T>>` |
| `groupingBy(keyFn, downstream)` | Kết hợp với `counting()`, `summingLong()`, `averagingLong()`, `mapping()`, `maxBy()`... |
| `partitioningBy(predicate)` | `Map<Boolean, List<T>>` |
| `joining(delimiter)` | Nối các String |

## Optional: thay cho việc trả về null

`max`, `min`, `findFirst`, `findAny`, `reduce` (không có giá trị khởi tạo) trả về `Optional`, vì kết quả có thể không tồn tại.

```java
optional.map(User::email).filter(e -> e.contains("@")).orElse("không có email");
optional.orElseThrow(() -> new NotFoundException("Không tìm thấy user"));
optional.ifPresent(u -> send(u));
```

:::caution[Bẫy với Optional]
- **Đừng gọi `optional.get()`** khi chưa kiểm tra: nếu rỗng nó ném `NoSuchElementException`, không khác gì NPE. Dùng `orElse`, `orElseGet`, `orElseThrow`.
- **`orElse(x)` luôn tính `x`**, kể cả khi Optional có giá trị. Nếu `x` tốn kém (gọi database, tạo object lớn) thì dùng `orElseGet(() -> x)`.
- **Chỉ dùng Optional làm kiểu trả về.** Không dùng làm field, tham số method, hay phần tử trong collection.
:::

## `stream.toList()` và `Collectors.toList()`

| | `stream.toList()` (Java 16+) | `collect(Collectors.toList())` |
|---|---|---|
| Sửa được | **Không** (immutable) | Thực tế là `ArrayList`, sửa được (nhưng tài liệu không đảm bảo) |

Dùng `toList()` mặc định. Cần list sửa được thì dùng `Collectors.toCollection(ArrayList::new)`.

## Parallel stream

`parallelStream()` hoặc `.parallel()` chia dữ liệu ra xử lý trên nhiều thread của **ForkJoinPool chung** (common pool). Nghe hấp dẫn, nhưng:

- **Chỉ có lợi khi** dữ liệu lớn (hàng chục nghìn phần tử trở lên), mỗi phần tử tính toán nặng về CPU, và nguồn dữ liệu dễ chia đôi (`ArrayList`, mảng; không phải `LinkedList` hay `Stream.iterate`).
- **Có hại khi** làm việc IO (gọi database, gọi API) bên trong: các thread của common pool bị chặn, làm chậm cả những phần khác của ứng dụng cũng đang dùng pool này.
- **Sai kết quả khi** có side effect, ví dụ `forEach(list::add)` vào một `ArrayList` dùng chung.
- Thứ tự không được đảm bảo với `forEach` (dùng `forEachOrdered` nếu cần thứ tự).

Trong ứng dụng web backend, gần như **không nên** dùng parallel stream. Mỗi request đã chạy trên một thread riêng rồi.

## Bẫy thường gặp

:::caution[Bẫy thường gặp]
- **Stream chỉ dùng được một lần**: dùng lại sẽ ném `IllegalStateException`.
- **Không có thao tác kết thúc thì không có gì chạy**: viết `list.stream().map(...).peek(System.out::println)` mà không có `toList()` hay tương tự thì không in ra gì cả.
- **Không sửa nguồn dữ liệu trong lúc stream đang chạy**, và hạn chế side effect trong `map`/`filter`. `peek` chỉ nên dùng để debug.
- **`toMap` ném `IllegalStateException` khi trùng key**, và ném `NullPointerException` nếu value là `null`.
- **`sorted()` và `distinct()` phải giữ trạng thái**: `sorted()` cần đọc hết toàn bộ phần tử trước khi trả ra phần tử đầu tiên.
:::

## Tự kiểm tra

<details>
<summary>list.stream().filter(...).map(...).sorted().findFirst() có duyệt hết list không?</summary>

Có. `sorted()` phải nhận đủ mọi phần tử thì mới biết phần tử nào nhỏ nhất, nên toàn bộ phần tử đều đi qua `filter` và `map`. Nếu không có `sorted()`, `findFirst()` sẽ dừng ngay khi gặp phần tử đầu tiên thỏa điều kiện. Muốn lấy phần tử nhỏ nhất thì dùng `min(...)`, vừa O(n) vừa không phải sắp xếp.
</details>

<details>
<summary>Tính tổng lương bằng map(Employee::salary).reduce(0L, Long::sum) và mapToLong(Employee::salary).sum() khác nhau gì?</summary>

Kết quả như nhau. Bản `mapToLong` dùng `LongStream` nên làm việc với `long` nguyên thủy, không boxing thành `Long` cho mỗi phần tử, nên nhanh hơn và ít rác hơn. Với số liệu, ưu tiên `mapToInt`/`mapToLong`/`mapToDouble`.
</details>

<details>
<summary>Đếm số lần xuất hiện của mỗi từ trong một List&lt;String&gt; bằng Stream thế nào?</summary>

`words.stream().collect(Collectors.groupingBy(Function.identity(), Collectors.counting()))`, trả về `Map<String, Long>`.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="StreamPredict.java"
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;

public class StreamPredict {
    public static void main(String[] args) {
        long n = Stream.of(5, 3, 8, 1)
                .peek(x -> System.out.print("p" + x + " "))
                .filter(x -> x > 2)
                .peek(x -> System.out.print("f" + x + " "))
                .limit(2)
                .mapToInt(x -> x).sum();
        System.out.println("= " + n);                                       // (1)
        Stream.of(3, 1, 2)
                .peek(x -> System.out.print("a" + x + " "))
                .sorted()
                .peek(x -> System.out.print("b" + x + " "))
                .findFirst();
        System.out.println();                                               // (2)
        System.out.println(Stream.of(List.of(1, 2), List.of(3)).flatMap(List::stream).map(x -> x * x).toList()); // (3)
        System.out.println(IntStream.range(0, 0).max().isPresent());        // (4)
        System.out.println(Stream.of().allMatch(x -> false));               // (5)
        System.out.println(IntStream.iterate(1, x -> x * 3).takeWhile(x -> x < 50).sum()); // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
p5 f5 p3 f3 = 8
a3 a1 a2 b1 
[1, 4, 9]
false
true
40
```

- (1) Mỗi phần tử đi hết pipeline rồi mới tới phần tử kế tiếp. Đủ 2 phần tử thì dừng, nên 8 và 1 không được đọc.
- (2) `sorted` phải nhận **đủ** phần tử mới xếp được, nên `a` chạy hết 3 lần. Sau đó chỉ cần một phần tử.
- (4) Không có phần tử thì không có giá trị lớn nhất, nên trả về Optional rỗng.
- (5) "Mọi phần tử đều thỏa" luôn đúng khi không có phần tử nào.
- (6) 1 + 3 + 9 + 27. `takeWhile` cắt được stream vô hạn.
</details>

### 2. Sửa lỗi

Báo cáo "3 sản phẩm bán chạy nhất" ra kết quả sai. Sửa thứ tự các bước.

```java title="TopThreeBug.java"
import java.util.Comparator;
import java.util.List;

public class TopThreeBug {
    record Product(String name, int sold, boolean active) { }

    public static void main(String[] args) {
        List<Product> products = List.of(
                new Product("bút", 10, true), new Product("vở", 50, false),
                new Product("thước", 20, true), new Product("cặp", 90, true),
                new Product("mực", 70, true));
        List<String> top = products.stream()
                .limit(3)
                .sorted(Comparator.comparingInt(Product::sold).reversed())
                .filter(Product::active)
                .map(Product::name)
                .toList();
        System.out.println(top + " (mong đợi [cặp, mực, thước])");
    }
}
```

<details>
<summary>Lời giải</summary>

Các bước chạy đúng theo thứ tự viết. `limit(3)` đặt đầu tiên chỉ lấy 3 sản phẩm đầu danh sách, không phải 3 sản phẩm bán chạy. Thứ tự đúng: lọc, sắp xếp, rồi mới cắt. Lọc trước cũng giúp `sorted` làm ít việc hơn.

```java
.filter(Product::active)
.sorted(Comparator.comparingInt(Product::sold).reversed())
.limit(3)
```
</details>

### 3. Tự viết

Viết ba báo cáo từ danh sách bán hàng, mỗi báo cáo một pipeline, không dùng vòng lặp.

```java title="SalesReport.java"
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class SalesReport {
    record Sale(String category, String product, int quantity, long price) {
        long revenue() { return quantity * price; }
    }

    /** Doanh thu theo loại hàng, loại hàng xếp theo tên. */
    static Map<String, Long> revenueByCategory(List<Sale> sales) { return Map.of(); }        // TODO
    /** Sản phẩm có tổng doanh thu cao nhất, gộp các lần bán. Không có dữ liệu thì "không có". */
    static String bestProduct(List<Sale> sales) { return ""; }                               // TODO
    /** Tên các sản phẩm theo loại, không trùng, xếp theo tên, nối bằng dấu phẩy. */
    static Map<String, String> productNames(List<Sale> sales) { return Map.of(); }           // TODO

    public static void main(String[] args) {
        List<Sale> sales = List.of(
                new Sale("văn phòng", "vở", 2, 10), new Sale("điện tử", "chuột", 1, 50),
                new Sale("văn phòng", "bút", 30, 2), new Sale("văn phòng", "vở", 5, 10));
        check("doanh thu theo loại", "{văn phòng=130, điện tử=50}", revenueByCategory(sales).toString());
        check("sản phẩm tốt nhất", "vở", bestProduct(sales));
        check("không có dữ liệu", "không có", bestProduct(List.of()));
        check("tên sản phẩm", "{văn phòng=bút, vở, điện tử=chuột}", productNames(sales).toString());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `groupingBy(khóa, TreeMap::new, bộ gom)` cho ra map đã sắp xếp theo khóa.
- Muốn tìm nhóm lớn nhất: gom nhóm trước, rồi mở một stream mới trên `entrySet()`.
</details>

<details>
<summary>Lời giải</summary>

`bestProduct` cần hai pipeline nối nhau: pipeline đầu gộp các lần bán, pipeline sau tìm giá trị lớn nhất. Nếu chỉ tìm lần bán lớn nhất thì ra `bút` (60), dù tổng của `vở` là 70.

```java
/** Doanh thu theo loại hàng, loại hàng xếp theo tên. */
static Map<String, Long> revenueByCategory(List<Sale> sales) {
    return sales.stream().collect(Collectors.groupingBy(
            Sale::category, TreeMap::new, Collectors.summingLong(Sale::revenue)));
}

/** Sản phẩm có tổng doanh thu cao nhất, gộp các lần bán. Không có dữ liệu thì "không có". */
static String bestProduct(List<Sale> sales) {
    return sales.stream()
            .collect(Collectors.groupingBy(Sale::product, Collectors.summingLong(Sale::revenue)))
            .entrySet().stream()
            .max(Map.Entry.comparingByValue())
            .map(Map.Entry::getKey)
            .orElse("không có");
}

/** Tên các sản phẩm theo loại, không trùng, xếp theo tên, nối bằng dấu phẩy. */
static Map<String, String> productNames(List<Sale> sales) {
    return sales.stream()
            .sorted(Comparator.comparing(Sale::product))
            .collect(Collectors.groupingBy(Sale::category, TreeMap::new,
                    Collectors.collectingAndThen(
                            Collectors.mapping(Sale::product, Collectors.toList()),
                            names -> names.stream().distinct().collect(Collectors.joining(", ")))));
}
```
</details>

## Tóm tắt 30 giây

> Stream là pipeline xử lý dữ liệu, không lưu trữ, không sửa nguồn, và chỉ dùng được một lần. Thao tác trung gian (`filter`, `map`, `flatMap`, `sorted`) là lười, chỉ chạy khi gặp thao tác kết thúc (`toList`, `collect`, `count`...), và các phần tử đi qua pipeline từng phần tử một nên có thể ngắn mạch. `map` biến 1 thành 1, `flatMap` biến 1 thành nhiều rồi trải phẳng. Dùng `groupingBy`, `partitioningBy`, `toMap` (nhớ hàm gộp khi trùng key). Kết quả có thể không tồn tại thì trả về `Optional`. Parallel stream chỉ hợp với tác vụ CPU nặng trên dữ liệu lớn, gần như không dùng trong backend.

## Nguồn tham khảo

- [Jenkov: Java Stream API](https://jenkov.com/tutorials/java-functional-programming/streams.html)
- [Jenkov: Java Collections and Streams](https://jenkov.com/tutorials/java-collections/streams.html)
