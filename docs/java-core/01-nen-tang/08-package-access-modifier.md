---
title: Package và access modifier
sidebar_label: Package và access modifier
description: Package, import, cách chia package theo layer hoặc theo feature, 4 mức access modifier, private constructor.
tags: [java-core, oop]
---

## Câu hỏi tự hỏi

- Java có mấy mức access modifier? Mỗi mức cho phép truy cập từ đâu?
- `protected` khác default (package-private) thế nào?
- Lớp con override method có được giảm mức truy cập không?
- Chia package theo layer hay theo feature thì tốt hơn?

## Package: không gian tên và đơn vị đóng gói

**Package** nhóm các class liên quan và tạo **không gian tên**: `com.shop.order.Order` và `com.shop.invoice.Order` là hai class khác nhau. Tên package khớp với cây thư mục, và theo quy ước là tên miền viết ngược: `com.tencongty.tenduan...`.

```java
package com.shop.order;

import java.util.List;            // import một class
import java.util.*;               // import mọi class trong package (không gồm package con)
import static java.lang.Math.max; // import static: gọi max(...) không cần ghi Math.
```

`java.lang` (chứa `String`, `Integer`, `Math`, `System`...) được import tự động.

:::note
`import java.util.*` **không** import package con như `java.util.concurrent`. Trong Java, package `a.b` và `a.b.c` không có quan hệ cha con nào cả, chỉ có tên trông giống nhau.
:::

### Chia package: theo layer hay theo feature?

```
Theo layer                      Theo feature (chức năng)
com.shop                        com.shop
├── controller                  ├── order
│   ├── OrderController         │   ├── OrderController
│   └── UserController          │   ├── OrderService
├── service                     │   └── OrderRepository
│   ├── OrderService            └── user
│   └── UserService                 ├── UserController
└── repository                      ├── UserService
    ├── OrderRepository             └── UserRepository
    └── UserRepository
```

- **Theo layer** phổ biến trong các dự án Spring nhỏ và dễ hiểu với người mới. Nhưng khi dự án lớn, sửa một tính năng phải nhảy qua lại nhiều package, và mọi class đều phải để `public` để các layer gọi được nhau.
- **Theo feature** gom mọi thứ của một tính năng vào một chỗ. Có thể để các class nội bộ ở mức package-private, chỉ "mở" ra những gì package khác thật sự cần. Cách này **đóng gói tốt hơn** và dễ tách thành module hoặc microservice sau này.

## 4 mức access modifier

| Modifier | Cùng class | Cùng package | Lớp con (khác package) | Mọi nơi |
|---|---|---|---|---|
| `private` | ✅ | ❌ | ❌ | ❌ |
| *(không ghi gì)* default / package-private | ✅ | ✅ | ❌ | ❌ |
| `protected` | ✅ | ✅ | ✅ | ❌ |
| `public` | ✅ | ✅ | ✅ | ✅ |

Ghi nhớ: mỗi mức mở rộng thêm mức trước đó. `protected` = default + lớp con ở package khác.

```java
package com.shop.core;
public class Base {
    private   int a;  // chỉ trong Base
              int b;  // trong package com.shop.core
    protected int c;  // trong com.shop.core + mọi lớp con
    public    int d;  // mọi nơi
}

package com.shop.web;
public class Child extends com.shop.core.Base {
    void test() {
        c = 1;                 // OK: truy cập qua kế thừa (this.c)
        // b = 1;              // LỖI: b là package-private, khác package
        Base other = new Base();
        // other.c = 1;        // LỖI: ở khác package, protected chỉ truy cập được qua chính object của lớp con
    }
}
```

### Quy tắc khi kế thừa

Lớp con override method **không được giảm** mức truy cập (`public` thì không thành `protected` được), nhưng **được tăng** (`protected` có thể thành `public`). Lý do: code đang dùng lớp cha phải gọi được method trên mọi lớp con. Đây là nguyên tắc thay thế Liskov.

### Access modifier cho class

Class cấp cao nhất (top-level) chỉ có thể là `public` hoặc default. Mỗi file `.java` có tối đa **một** class `public`, và tên file phải trùng tên class đó. Nested class thì dùng được cả 4 mức.

## Private constructor

Đặt constructor là `private` để **ngăn bên ngoài tạo object** bằng `new`. Thường dùng cho:

- **Utility class** chỉ chứa method static, như `Math` hay `Collections`.
- **Singleton**: chỉ cho phép một object duy nhất.
- **Static factory method**: buộc tạo object qua method có tên rõ nghĩa, như `LocalDate.of(...)` hay `List.of(...)`.

```java title="PrivateConstructorDemo.java"
public class PrivateConstructorDemo {
    static final class StringUtils {
        private StringUtils() {
            throw new AssertionError("Không tạo object cho utility class");
        }
        static boolean isBlank(String s) { return s == null || s.isBlank(); }
    }

    static final class Money {
        private final long amount;
        private Money(long amount) { this.amount = amount; }
        static Money ofVnd(long amount) {          // static factory: tên rõ nghĩa, có thể kiểm tra đầu vào
            if (amount < 0) throw new IllegalArgumentException("Số tiền âm");
            return new Money(amount);
        }
        @Override public String toString() { return amount + " VND"; }
    }

    public static void main(String[] args) {
        System.out.println(StringUtils.isBlank("  "));  // true
        System.out.println(Money.ofVnd(50_000));        // 50000 VND
    }
}
```

## Tự kiểm tra

<details>
<summary>Một method không ghi access modifier trong class public có gọi được từ package khác không?</summary>

Không. Không ghi gì nghĩa là package-private: chỉ gọi được từ cùng package, dù class chứa nó là `public`.
</details>

<details>
<summary>Method trong interface không ghi modifier thì có mức truy cập gì?</summary>

Method trừu tượng và default method trong interface mặc định là `public`. Từ Java 9, interface có thể có thêm method `private` để dùng chung code giữa các default method.
</details>

<details>
<summary>Tại sao nên để field là private thay vì protected?</summary>

Field `protected` cho phép mọi lớp con, kể cả lớp con do người khác viết ở package khác, đọc và sửa trực tiếp trạng thái. Lớp cha mất quyền kiểm soát tính hợp lệ của dữ liệu, và không thể đổi cách lưu trữ mà không làm hỏng lớp con. Để `private` kèm method `protected` khi thật sự cần.
</details>

## Thực hành

### 1. Đoán kết quả

Dự án có hai file ở hai package. Trong `Main.java`, những dòng nào **không** biên dịch được?

```java title="Main.java"
// File: shop/Product.java
package shop;

public class Product {
    public String name = "Bút";
    protected int stock = 5;
    int price = 1000;
    private int cost = 700;

    public int margin() { return price - cost; }
}
// File: app/Main.java
package app;

import shop.Product;

public class Main extends Product {
    void test(Product other) {
        System.out.println(other.name);       // (1)
        System.out.println(other.stock);      // (2)
        System.out.println(this.stock);       // (3)
        System.out.println(other.price);      // (4)
        System.out.println(other.cost);       // (5)
        System.out.println(other.margin());   // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

Kết quả từ `javac`, ba lỗi ứng với (2), (4) và (5):

```text
app/Main.java:8: error: stock has protected access in Product
app/Main.java:10: error: price is not public in Product; cannot be accessed from outside package
app/Main.java:11: error: cost has private access in Product
```

- (2) và (3): khác package thì lớp con chỉ dùng được thành phần `protected` qua **chính nó** (`this` hoặc biến kiểu `Main`), không dùng được qua một biến kiểu `Product`.
- (4) Không ghi modifier thì chỉ dùng được trong cùng package, kể cả lớp con cũng không.
- (5) `private` chỉ dùng được trong chính class `Product`.
- (6) `margin()` là `public`, bên trong nó đọc `cost` là chuyện của `Product`.
</details>

### 2. Sửa lỗi

`MathUtils` chỉ chứa method `static`, nhưng ai cũng tạo object hoặc kế thừa được. Sửa để cả hai việc đó không biên dịch được, và xóa các dòng dùng sai.

```java title="UtilityDemo.java"
public class UtilityDemo {
    static class MathUtils {
        static int clamp(int v, int min, int max) { return Math.max(min, Math.min(max, v)); }
    }
    static class MyUtils extends MathUtils { }

    public static void main(String[] args) {
        MathUtils useless = new MyUtils();
        System.out.println("Tạo được object vô nghĩa: " + (useless != null));
        System.out.println(MathUtils.clamp(150, 0, 100));
    }
}
```

<details>
<summary>Lời giải</summary>

`private` constructor chặn việc tạo object từ class khác, `final` chặn kế thừa. Một class chỉ có constructor `private` thì class ở file khác cũng không kế thừa được, nhưng ghi `final` cho rõ ý định.

Lưu ý: ở đây hai class nằm chung trong `UtilityDemo` nên vẫn gọi được constructor `private` của nhau. Khi `MathUtils` là file riêng thì không.

```java
static final class MathUtils {
    private MathUtils() { }
    static int clamp(int v, int min, int max) { return Math.max(min, Math.min(max, v)); }
}

// không còn tạo được object MathUtils
```
</details>

### 3. Tự viết

Viết `Temperature` chỉ tạo được qua `ofCelsius` và `ofFahrenheit`. Nhiệt độ dưới -273.15°C phải bị từ chối bằng `IllegalArgumentException`.

```java title="TemperatureDemo.java"
public class TemperatureDemo {
    static final class Temperature {
        private final double celsius;
        private Temperature(double celsius) { this.celsius = celsius; }

        static Temperature ofCelsius(double c) { return new Temperature(0); }       // TODO
        static Temperature ofFahrenheit(double f) { return new Temperature(0); }    // TODO
        double celsius() { return celsius; }
    }

    static boolean rejected(double celsius) {
        try {
            Temperature.ofCelsius(celsius);
            return false;
        } catch (IllegalArgumentException e) {
            return true;
        }
    }

    public static void main(String[] args) {
        check("25°C", 25.0, Temperature.ofCelsius(25).celsius());
        check("212°F là 100°C", 100.0, Temperature.ofFahrenheit(212).celsius());
        check("-40 giống nhau ở hai thang", -40.0, Temperature.ofFahrenheit(-40).celsius());
        check("đúng biên được nhận", false, rejected(-273.15));
        check("dưới biên bị từ chối", true, rejected(-300));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Công thức: C = (F - 32) × 5 / 9.
- Cho `ofFahrenheit` gọi `ofCelsius`, để việc kiểm tra chỉ nằm ở một chỗ.
</details>

<details>
<summary>Lời giải</summary>

Hai constructor cùng nhận `double` thì không thể tồn tại song song vì trùng chữ ký. Static factory giải quyết được nhờ có **tên**.

```java
static Temperature ofCelsius(double c) {
    if (c < -273.15) throw new IllegalArgumentException("Dưới độ không tuyệt đối: " + c);
    return new Temperature(c);
}
static Temperature ofFahrenheit(double f) {
    return ofCelsius((f - 32) * 5 / 9);
}
```
</details>

## Tóm tắt 30 giây

> Package tạo không gian tên và là ranh giới đóng gói. Java có 4 mức truy cập theo thứ tự mở rộng dần: `private` (trong class), default (trong package), `protected` (thêm lớp con ở package khác), `public` (mọi nơi). Override không được giảm mức truy cập. Private constructor dùng cho utility class, singleton và static factory method.

## Nguồn tham khảo

- [Jenkov: Java Packages](https://jenkov.com/tutorials/java/packages.html)
- [Jenkov: Java Access Modifiers](https://jenkov.com/tutorials/java/access-modifiers.html)
- [Jenkov: Java Scoped Access](https://jenkov.com/tutorials/java/scoped-access-access-scoping.html)
