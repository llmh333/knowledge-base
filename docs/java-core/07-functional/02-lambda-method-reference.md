---
title: Lambda và method reference
sidebar_label: Lambda và method reference
description: Cú pháp lambda, lambda khớp với functional interface thế nào, lambda khác anonymous class, variable capture và effectively final, 4 loại method reference.
tags: [functional]
---

## Câu hỏi tự hỏi

- Lambda là gì? Lambda có kiểu dữ liệu gì?
- Lambda khác anonymous class thế nào?
- Tại sao biến cục bộ dùng trong lambda phải là effectively final?
- Có những loại method reference nào?

## Lambda: một hàm không tên viết gọn

Lambda là cách viết ngắn gọn cho **cài đặt của một interface chỉ có một method trừu tượng** (functional interface).

```java
// Anonymous class (trước Java 8)
Comparator<String> byLength = new Comparator<String>() {
    @Override
    public int compare(String a, String b) {
        return Integer.compare(a.length(), b.length());
    }
};

// Lambda: chỉ giữ lại phần thật sự quan trọng
Comparator<String> byLength2 = (a, b) -> Integer.compare(a.length(), b.length());
```

### Các dạng cú pháp

```java
Runnable r          = () -> System.out.println("không tham số");
Function<String, Integer> len = s -> s.length();          // 1 tham số: bỏ được ngoặc
BinaryOperator<Integer> add   = (a, b) -> a + b;          // nhiều tham số
BinaryOperator<Integer> add2  = (Integer a, Integer b) -> a + b; // ghi rõ kiểu
BiFunction<String, String, String> join = (var a, var b) -> a + b; // var (Java 11+), để gắn annotation
Function<Integer, String> classify = n -> {               // thân nhiều lệnh: cần {} và return
    if (n < 0) return "âm";
    return "không âm";
};
```

## Lambda có kiểu gì?

Lambda **không có kiểu riêng**. Kiểu của nó được suy ra từ **ngữ cảnh**: biến được gán vào, hoặc tham số của method nhận nó. Ngữ cảnh đó phải là một functional interface. Cơ chế này gọi là **target typing**.

```java
Runnable r = () -> {};                  // lambda này là một Runnable
Callable<String> c = () -> "xong";      // cùng dạng "() -> giá trị", nhưng lần này là Callable
var x = () -> {};                       // LỖI: không có ngữ cảnh để biết đây là interface nào
```

Trình biên dịch kiểm tra số tham số, kiểu tham số và kiểu trả về của lambda có khớp với method trừu tượng duy nhất của interface hay không.

## Lambda khác anonymous class thế nào?

| | Anonymous class | Lambda |
|---|---|---|
| Cài đặt được | Interface bất kỳ, abstract class | Chỉ functional interface |
| `this` trỏ tới | Object anonymous class | Object của **class bao ngoài** |
| Có field, state riêng | Có | Không |
| Biên dịch thành | Một file `.class` riêng (`Outer$1.class`) | `invokedynamic`, JVM sinh cài đặt lúc chạy, không có file `.class` riêng |
| Tạo object mới mỗi lần | Có | Lambda không capture biến nào có thể được dùng lại một object duy nhất |

## Variable capture: lambda dùng biến bên ngoài

```java title="LambdaCaptureDemo.java"
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

public class LambdaCaptureDemo {
    private int instanceCounter = 0;
    private static int staticCounter = 0;

    void demo() {
        String prefix = "Xin chào ";               // effectively final: không bị gán lại
        List<String> names = List.of("An", "Bình");
        names.forEach(n -> System.out.println(prefix + n));

        // prefix = "Hi ";                         // bỏ comment thì dòng forEach bên trên lỗi biên dịch

        // Field instance và static thì SỬA ĐƯỢC trong lambda (lambda capture `this`, không copy field)
        names.forEach(n -> instanceCounter++);
        names.forEach(n -> staticCounter++);
        System.out.println(instanceCounter + " " + staticCounter); // 2 2

        // Muốn "đếm" bằng biến cục bộ: phải lách qua một object thay đổi được
        AtomicInteger count = new AtomicInteger();
        names.forEach(n -> count.incrementAndGet());
        System.out.println(count.get());           // 2, nhưng trong thực tế nên dùng names.size() hay stream.count()

        // Lambda có thể sống lâu hơn method tạo ra nó: nó giữ BẢN SAO của giá trị
        Supplier<String> greeter = makeGreeter("Châu");
        System.out.println(greeter.get());
    }

    static Supplier<String> makeGreeter(String name) {
        String greeting = "Chào " + name;
        return () -> greeting;                     // biến greeting đã "chết" khi method kết thúc, nhưng giá trị được copy vào lambda
    }

    public static void main(String[] args) {
        new LambdaCaptureDemo().demo();
    }
}
```

**Tại sao biến cục bộ phải effectively final?** Biến cục bộ nằm trên stack và biến mất khi method kết thúc, nhưng lambda có thể còn sống (như `makeGreeter` ở trên, hay khi lambda được chạy trên thread khác). Vì vậy Java **copy giá trị** biến vào lambda. Nếu biến được phép thay đổi sau đó, bản gốc và bản copy sẽ lệch nhau, và nếu có nhiều thread thì còn gây race condition. Java chặn luôn bằng quy tắc effectively final.

:::caution[Bẫy: lách quy tắc bằng mảng hoặc AtomicInteger]
`int[] sum = {0}; list.forEach(x -> sum[0] += x);` biên dịch được, nhưng là dấu hiệu bạn đang viết code mệnh lệnh trong vỏ bọc lambda, và sẽ sai khi chạy song song. Hãy dùng `list.stream().mapToInt(...).sum()` hoặc `reduce`.
:::

## Method reference: lambda còn ngắn hơn

Khi lambda chỉ làm đúng một việc là **gọi một method có sẵn**, viết method reference cho gọn:

| Loại | Cú pháp | Lambda tương đương |
|---|---|---|
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method của **một object cụ thể** | `System.out::println` | `x -> System.out.println(x)` |
| Instance method của **tham số đầu tiên** | `String::toUpperCase` | `s -> s.toUpperCase()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

```java
List<String> raw = List.of("3", "1", "2");
List<Integer> nums = raw.stream().map(Integer::parseInt).toList();     // static
nums.forEach(System.out::println);                                      // object cụ thể
List<String> upper = raw.stream().map(String::toUpperCase).toList();    // tham số đầu tiên
Comparator<String> cmp = String::compareTo;                             // (a, b) -> a.compareTo(b)
Supplier<List<String>> factory = ArrayList::new;                        // constructor
Function<Integer, int[]> arrayMaker = int[]::new;                       // tạo mảng có kích thước n
```

Loại thứ ba hay gây nhầm nhất: `String::compareTo` dùng làm `Comparator<String>` thì **tham số thứ nhất** trở thành object gọi method, **tham số thứ hai** trở thành đối số: `(a, b) -> a.compareTo(b)`.

## Tự kiểm tra

<details>
<summary>Trong lambda, gọi this.toString() thì ra toString của object nào?</summary>

Của object thuộc class **bao ngoài** chứa lambda. Lambda không tạo ra phạm vi `this` mới. Trong anonymous class thì `this` là chính object anonymous class.
</details>

<details>
<summary>Lambda có ném được checked exception không?</summary>

Chỉ khi method trừu tượng của functional interface có khai báo `throws` exception đó. `Function`, `Consumer`, `Supplier` không khai báo `throws`, nên lambda gán cho chúng không ném được checked exception, mà phải bắt bên trong hoặc bọc thành unchecked exception. `Callable` thì có `throws Exception` nên ném được.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="CapturePredict.java"
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

public class CapturePredict {
    int field = 1;

    Supplier<Integer> readField() { return () -> field; }

    public static void main(String[] args) {
        List<Supplier<Integer>> list = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            int copy = i;
            list.add(() -> copy * 10);
        }
        for (Supplier<Integer> s : list) System.out.print(s.get() + " ");
        System.out.println();                                  // (1)

        StringBuilder sb = new StringBuilder("a");
        Supplier<String> late = () -> sb.toString();
        sb.append("b");
        System.out.println(late.get());                        // (2)

        CapturePredict p = new CapturePredict();
        Supplier<Integer> r = p.readField();
        p.field = 99;
        System.out.println(r.get());                           // (3)

        String s = "xin chào";
        Supplier<Integer> len = s::length;
        Supplier<String> now = () -> { System.out.print("[chạy] "); return "xong"; };
        System.out.println(len.get());                         // (4)
        now.get();
        System.out.println(now.get());                         // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
0 10 20 
ab
99
8
[chạy] [chạy] xong
```

- (1) Mỗi vòng lặp có một biến `copy` riêng, nên mỗi lambda giữ một giá trị riêng.
- (2) Lambda giữ bản sao của **địa chỉ**, không phải của nội dung. Object bị sửa thì lambda thấy.
- (3) Lambda giữ `this`, rồi đọc `field` lúc **chạy**, không phải lúc tạo.
- (5) Thân lambda chạy mỗi lần gọi `get()`. Lời gọi đầu in `[chạy]` rồi bỏ kết quả.
</details>

### 2. Sửa lỗi

Đếm số đơn bị lỗi trong `forEach` không biên dịch được. Sửa theo cách không cần biến đếm.

```java title="CountBug.java"
import java.util.List;

public class CountBug {
    record Order(String id, boolean failed) { }

    public static void main(String[] args) {
        List<Order> orders = List.of(new Order("1", true), new Order("2", false), new Order("3", true));
        int failed = 0;
        orders.forEach(o -> { if (o.failed()) failed++; });
        System.out.println("Số đơn lỗi: " + failed);
    }
}
```

<details>
<summary>Lời giải</summary>

Lambda chỉ dùng được biến cục bộ **effectively final**. Cách lách bằng mảng `int[] failed = {0}` biên dịch được, nhưng sai khi chạy song song. Mô tả thẳng điều muốn có ("đếm các đơn lỗi") thì không cần biến nào bị sửa.

```java
long failed = orders.stream().filter(Order::failed).count();
```
</details>

### 3. Tự viết

Viết `CommandBus`: đăng ký lệnh theo tên, mỗi lệnh là một lambda nhận tham số và trả về kết quả. Lệnh không tồn tại thì trả về thông báo.

```java title="CommandBusDemo.java"
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;

public class CommandBusDemo {
    static class CommandBus {
        private final Map<String, Function<String, String>> commands = new TreeMap<>();

        void register(String name, Function<String, String> action) { }    // TODO
        /** Ví dụ: run("upper xin chào") chạy lệnh "upper" với tham số "xin chào". */
        String run(String line) { return ""; }                             // TODO
        String help() { return String.join(", ", commands.keySet()); }
    }

    static String reverse(String s) { return new StringBuilder(s).reverse().toString(); }

    public static void main(String[] args) {
        CommandBus bus = new CommandBus();
        bus.register("upper", String::toUpperCase);           // method của chính tham số
        bus.register("reverse", CommandBusDemo::reverse);     // method static
        bus.register("help", arg -> bus.help());              // lambda không dùng tham số
        check("method reference tới instance method", "XIN CHÀO", bus.run("upper xin chào"));
        check("method reference tới static method", "cba", bus.run("reverse abc"));
        check("lệnh không có tham số", "help, reverse, upper", bus.run("help"));
        check("lệnh không tồn tại", "không có lệnh xoa", bus.run("xoa het"));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `line.split(" ", 2)` tách thành tối đa 2 phần: tên lệnh và phần còn lại.
- `getOrDefault` nhận được một lambda làm giá trị mặc định.
</details>

<details>
<summary>Lời giải</summary>

Map từ tên tới lambda thay được một `switch` dài. Thêm lệnh mới không phải sửa `CommandBus`.

```java
void register(String name, Function<String, String> action) { commands.put(name, action); }

/** Ví dụ: run("upper xin chào") chạy lệnh "upper" với tham số "xin chào". */
String run(String line) {
    String[] parts = line.split(" ", 2);
    String arg = parts.length > 1 ? parts[1] : "";
    return commands.getOrDefault(parts[0], a -> "không có lệnh " + parts[0]).apply(arg);
}
```
</details>

## Tóm tắt 30 giây

> Lambda là cài đặt ngắn gọn cho functional interface. Bản thân lambda không có kiểu riêng, kiểu được suy ra từ ngữ cảnh (target typing). Khác anonymous class: `this` trong lambda là object bao ngoài, lambda không có state, và được biên dịch bằng `invokedynamic` thay vì sinh file class riêng. Biến cục bộ dùng trong lambda phải effectively final vì giá trị được copy vào lambda. Method reference (`Class::method`) là cách viết gọn khi lambda chỉ gọi một method có sẵn.

## Nguồn tham khảo

- [Jenkov: Java Lambda Expressions](https://jenkov.com/tutorials/java/lambda-expressions.html)
