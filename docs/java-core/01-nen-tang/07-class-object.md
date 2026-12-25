---
title: "Class, object, field, method, constructor"
sidebar_label: Class và object
description: Class và object, static và instance, pass-by-value, overloading, constructor chaining, thứ tự khởi tạo, final.
tags: [java-core, oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Java truyền tham trị hay tham chiếu?
- `static` field/method khác instance field/method thế nào? Method `static` có gọi được method thường không?
- Constructor mặc định là gì? Khi nào trình biên dịch không tạo nó nữa?
- Thứ tự khởi tạo của một object diễn ra thế nào?
- `final` dùng cho biến, method, class nghĩa là gì?

## Class là bản thiết kế, object là sản phẩm

Một **class** mô tả object gồm những **dữ liệu** (field) và **hành vi** (method) nào. Mỗi lần gọi `new`, JVM cấp phát một **object** trên heap theo bản thiết kế đó. Mỗi object có bản sao field riêng.

```java
public class Account {
    private static int count = 0;   // static: thuộc về CLASS, mọi object dùng chung một bản
    private final String id;        // instance field: mỗi object có bản riêng
    private long balance;

    public Account(String id) {     // constructor
        this.id = id;
        count++;
    }

    public void deposit(long amount) { balance += amount; }  // instance method
    public static int getCount() { return count; }           // static method
}
```

| | Instance (không có `static`) | `static` |
|---|---|---|
| Thuộc về | Từng object | Class |
| Số bản sao | Mỗi object một bản | Một bản duy nhất |
| Truy cập | `obj.method()` | `ClassName.method()` |
| Dùng `this` | Có | **Không**, vì không gắn với object nào |
| Gọi được thành phần instance | Có | **Không trực tiếp**, phải có một object cụ thể |

## Java luôn truyền tham trị (pass-by-value)

Đây là câu hỏi kinh điển. Java **luôn truyền tham trị**: method nhận một **bản sao** của giá trị biến.

- Với primitive: bản sao của giá trị.
- Với object: bản sao của **địa chỉ**. Method và bên gọi cùng trỏ tới một object, nên **sửa nội dung object** thì bên ngoài thấy. Nhưng **gán biến sang object khác** thì chỉ bản sao bị đổi, bên ngoài không bị ảnh hưởng.

```java title="PassByValueDemo.java"
public class PassByValueDemo {
    static class Box { int value; Box(int v) { value = v; } }

    static void change(int n, Box box1, Box box2) {
        n = 100;               // chỉ đổi bản sao
        box1.value = 100;      // sửa object mà cả hai bên cùng trỏ tới
        box2 = new Box(100);   // bản sao địa chỉ trỏ sang object mới, bên ngoài không đổi
    }

    public static void main(String[] args) {
        int n = 1;
        Box a = new Box(1);
        Box b = new Box(1);
        change(n, a, b);
        System.out.println(n + " " + a.value + " " + b.value); // 1 100 1
    }
}
```

:::caution[Bẫy phỏng vấn]
Câu "object được truyền theo tham chiếu" là **sai**. Nếu Java truyền theo tham chiếu thật sự, thì sau khi gán `box2 = new Box(100)` trong method, biến `b` bên ngoài cũng phải trỏ sang object mới. Thực tế không như vậy.
:::

## Method: chữ ký và overloading

**Chữ ký method** gồm tên method và danh sách kiểu tham số. Kiểu trả về **không** thuộc chữ ký.

**Overloading** là việc khai báo nhiều method cùng tên nhưng khác danh sách tham số. Trình biên dịch chọn method nào **lúc biên dịch**, dựa vào kiểu khai báo của đối số.

```java
void print(int x)    { ... }
void print(long x)   { ... }
void print(Object x) { ... }
// int print(int x)  { ... }  LỖI: chỉ khác kiểu trả về thì không phải overloading

print(5);    // gọi print(int)
print(5L);   // gọi print(long)
print("a");  // gọi print(Object)
```

## Constructor

- Constructor có cùng tên với class và **không có kiểu trả về**.
- Nếu bạn **không viết constructor nào**, trình biên dịch tự thêm một **constructor mặc định không tham số**. Chỉ cần bạn viết một constructor bất kỳ, constructor mặc định sẽ **không** được tạo nữa.
- `this(...)` gọi constructor khác của cùng class, `super(...)` gọi constructor của lớp cha. Lệnh này phải đứng **đầu tiên** trong constructor. Nếu không viết, trình biên dịch tự chèn `super()`.

### Thứ tự khởi tạo

```java title="InitOrderDemo.java"
public class InitOrderDemo {
    static class Parent {
        static { System.out.println("1. static block của Parent"); }
        { System.out.println("3. instance block của Parent"); }
        Parent() { System.out.println("4. constructor Parent"); }
    }

    static class Child extends Parent {
        static { System.out.println("2. static block của Child"); }
        private String name = initName();
        { System.out.println("6. instance block của Child"); }
        Child() {
            super();   // trình biên dịch tự chèn nếu không viết
            System.out.println("7. constructor Child");
        }
        private String initName() { System.out.println("5. khởi tạo field của Child"); return "child"; }
    }

    public static void main(String[] args) {
        new Child();
        System.out.println("--- tạo object thứ hai: static block KHÔNG chạy lại ---");
        new Child();
    }
}
```

Quy tắc:
1. **Static** (field static và static block) chạy **một lần** khi class được nạp, lớp cha trước lớp con.
2. Mỗi lần `new`: phần của **lớp cha** khởi tạo xong hoàn toàn rồi mới tới lớp con.
3. Trong mỗi class: khởi tạo field và instance block **theo thứ tự xuất hiện trong code**, sau đó mới chạy thân constructor.

## Từ khóa `final`

| Dùng cho | Ý nghĩa |
|---|---|
| Biến cục bộ / tham số | Chỉ được gán **một lần** |
| Field | Phải được gán đúng một lần, khi khai báo hoặc trong constructor |
| Method | Lớp con **không được override** |
| Class | **Không được kế thừa** (ví dụ `String`, `Integer`) |

:::caution[Bẫy: final không có nghĩa là immutable]
```java
final List<String> names = new ArrayList<>();
names.add("An");           // OK: nội dung object vẫn sửa được
names = new ArrayList<>(); // LỖI: không gán biến sang object khác được
```
`final` chỉ khóa **biến** (địa chỉ), không khóa **object** mà biến trỏ tới.
:::

## Tự kiểm tra

<details>
<summary>Viết method swap(Integer a, Integer b) để hoán đổi giá trị hai biến của bên gọi có được không?</summary>

Không. Method chỉ nhận bản sao địa chỉ, hoán đổi hai bản sao không ảnh hưởng tới biến bên ngoài. Hơn nữa `Integer` là immutable nên cũng không sửa được nội dung. Đây là hệ quả trực tiếp của pass-by-value.
</details>

<details>
<summary>Class Parent chỉ có constructor Parent(String name). Class Child extends Parent không viết constructor nào. Có biên dịch được không?</summary>

Không. Trình biên dịch tạo constructor mặc định cho `Child`, trong đó tự gọi `super()`. Nhưng `Parent` không có constructor không tham số nên báo lỗi. Phải viết constructor cho `Child` và gọi `super(name)`.
</details>

<details>
<summary>Method static có thể override được không?</summary>

Không. Lớp con khai báo method static cùng chữ ký chỉ **che** (hide) method của lớp cha. Method nào được gọi phụ thuộc vào **kiểu khai báo** của biến lúc biên dịch, không phụ thuộc kiểu thực của object. Vì vậy không có đa hình với method static.
</details>

## Tóm tắt 30 giây

> Class là bản thiết kế, object là thể hiện được tạo bằng `new` trên heap. Thành phần `static` thuộc về class và có một bản duy nhất, thành phần instance thì mỗi object một bản. Java luôn truyền tham trị: với object, đó là bản sao địa chỉ, nên sửa nội dung thì bên ngoài thấy còn gán lại thì không. Constructor mặc định chỉ được tạo khi bạn không viết constructor nào. Khi khởi tạo, static chạy một lần, rồi tới phần lớp cha, sau đó mới tới lớp con.

## Nguồn tham khảo

- [Jenkov: Java Classes](https://jenkov.com/tutorials/java/classes.html)
- [Jenkov: Java Fields](https://jenkov.com/tutorials/java/fields.html)
- [Jenkov: Java Methods](https://jenkov.com/tutorials/java/methods.html)
- [Jenkov: Java Constructors](https://jenkov.com/tutorials/java/constructors.html)
