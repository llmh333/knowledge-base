---
title: "Java chạy như thế nào: JDK, JRE, JVM"
sidebar_label: JDK, JRE, JVM
description: Từ file .java đến chương trình đang chạy, vai trò của javac, bytecode, JVM, JIT, JRE và JDK.
tags: [java-core, jvm]
---

## Câu hỏi tự hỏi

- JDK, JRE và JVM khác nhau thế nào?
- "Write once, run anywhere" nghĩa là gì? Java có phải ngôn ngữ thông dịch không?
- Tại sao hàm `main` phải là `public static void`?
- Bytecode là gì?

## Bản chất: từ file `.java` đến chương trình đang chạy

```mermaid
flowchart LR
  A[Hello.java<br/>mã nguồn] -->|javac biên dịch| B[Hello.class<br/>bytecode]
  B -->|ClassLoader nạp| C[JVM]
  C -->|Interpreter| D[Chạy từng lệnh]
  C -->|JIT compiler| E[Mã máy native<br/>cho đoạn code chạy nhiều]
```

1. **`javac`** biên dịch mã nguồn `.java` thành **bytecode** (file `.class`). Bytecode không phải mã máy của Intel hay ARM, mà là tập lệnh của một "máy ảo".
2. **JVM (Java Virtual Machine)** nạp file `.class` và thực thi bytecode. Mỗi hệ điều hành có một bản JVM riêng, nhưng tất cả đều hiểu cùng một loại bytecode. Đó chính là ý nghĩa của **"write once, run anywhere"**: bạn phân phối bytecode, còn JVM lo phần khác biệt giữa các nền tảng.
3. Bên trong JVM, bytecode ban đầu được **thông dịch** (interpret). Những đoạn code chạy nhiều lần ("hot code") sẽ được **JIT compiler** (Just-In-Time) biên dịch sang mã máy native để chạy nhanh. Vì vậy Java **vừa biên dịch vừa thông dịch**: biên dịch sang bytecode trước, rồi lúc chạy vừa thông dịch vừa JIT.

### JDK, JRE, JVM lồng nhau

```mermaid
flowchart TB
  subgraph JDK["JDK: bộ công cụ phát triển"]
    T["javac, jar, javadoc, jshell, jdb..."]
    subgraph JRE["JRE: môi trường chạy"]
      L["Thư viện chuẩn (Java API):<br/>java.lang, java.util, java.io..."]
      subgraph JVM["JVM"]
        V["ClassLoader, Interpreter,<br/>JIT, Garbage Collector"]
      end
    end
  end
```

| Thành phần | Gồm những gì | Ai cần |
|---|---|---|
| **JVM** | Máy ảo thực thi bytecode, quản lý bộ nhớ và GC | Mọi chương trình Java |
| **JRE** | JVM + thư viện chuẩn (Java API) | Người chỉ cần **chạy** ứng dụng |
| **JDK** | JRE + công cụ phát triển (`javac`, `jar`, `jshell`...) | Lập trình viên |

:::tip[Thực tế hiện nay]
Từ Java 11, Oracle không còn phát hành bản JRE riêng. Bạn cài JDK, còn khi đóng gói ứng dụng (ví dụ Docker image) có thể dùng `jlink` để tạo một runtime tối giản chỉ chứa những module ứng dụng cần.
:::

## Hàm `main`: điểm bắt đầu của chương trình

```java title="Hello.java"
public class Hello {
    public static void main(String[] args) {
        System.out.println("Xin chào, số tham số: " + args.length);
        for (String arg : args) {
            System.out.println("- " + arg);
        }
    }
}
```

Biên dịch và chạy:

```bash
javac Hello.java        # tạo ra Hello.class
java Hello an binh      # chạy class Hello, truyền 2 tham số
java Hello.java an binh # Java 11+: chạy thẳng file nguồn, không cần javac
```

Tại sao lại là `public static void main(String[] args)`?

| Từ khóa | Lý do |
|---|---|
| `public` | JVM ở "bên ngoài" class nên phải gọi được hàm này |
| `static` | JVM gọi hàm **trước khi** có bất kỳ object nào, nên hàm phải thuộc về class chứ không thuộc về object |
| `void` | Chương trình kết thúc thì không trả giá trị cho JVM. Muốn trả mã thoát thì dùng `System.exit(code)` |
| `String[] args` | Các tham số dòng lệnh |

:::note[Java 21+]
Từ Java 21 (preview) đến Java 25 (chính thức), bạn có thể viết `void main()` ngắn gọn mà không cần `public static` hay `String[] args`. Nhưng bạn vẫn nên giải thích được dạng đầy đủ ở trên.
:::

## Classpath và package

Khi dự án có nhiều file, mã nguồn được đặt trong cây thư mục khớp với **package**, và file `.class` được sinh ra theo cùng cấu trúc:

```
src/com/example/app/Main.java     →   classes/com/example/app/Main.class
```

```bash
javac -d classes src/com/example/app/Main.java
java -cp classes com.example.app.Main   # -cp: nơi JVM tìm file .class
```

**Classpath** là danh sách thư mục và file `.jar` mà JVM dùng để tìm class. Maven và Gradle tự lo phần này cho bạn, nhưng hiểu nó giúp bạn đọc được lỗi `ClassNotFoundException` và `NoClassDefFoundError`.

## Bẫy thường gặp

:::caution[Bẫy thường gặp]
- **"Java là ngôn ngữ thông dịch"**: chưa đúng. Java biên dịch sang bytecode, sau đó JVM vừa thông dịch vừa dùng JIT để biên dịch sang mã máy.
- **"JVM độc lập nền tảng"**: sai. **Bytecode** mới độc lập nền tảng. JVM thì mỗi hệ điều hành có một bản riêng.
- **`ClassNotFoundException` và `NoClassDefFoundError`**: cái đầu xảy ra khi bạn chủ động nạp class theo tên (ví dụ `Class.forName`) mà không tìm thấy. Cái sau xảy ra khi class có lúc biên dịch nhưng thiếu lúc chạy.
:::

## Tự kiểm tra

<details>
<summary>Một máy chỉ cài JRE thì có biên dịch được file .java không?</summary>

Không. JRE chỉ có JVM và thư viện chuẩn để **chạy** bytecode. Công cụ biên dịch `javac` nằm trong JDK.
</details>

<details>
<summary>Nếu bỏ từ khóa static khỏi hàm main thì chuyện gì xảy ra?</summary>

Code vẫn biên dịch được, nhưng khi chạy (với các bản Java trước 21) JVM báo lỗi không tìm thấy hàm main hợp lệ. JVM cần gọi `main` mà không phải tạo object, nên hàm phải là `static`.
</details>

<details>
<summary>JIT compiler giúp gì, và tại sao ứng dụng Java thường chạy chậm lúc mới khởi động?</summary>

JIT biên dịch những đoạn code chạy nhiều lần sang mã máy native, nên sau một thời gian chương trình chạy nhanh hơn hẳn. Lúc mới khởi động, phần lớn code vẫn đang được thông dịch và JIT chưa kịp tối ưu. Giai đoạn này gọi là "warm-up".
</details>

## Thực hành

### 1. Đoán kết quả

Chạy bằng lệnh `java ArgsPredict.java An "Bình Minh" 3`. Ghi ra giấy từng dòng in ra, rồi mới chạy.

```java title="ArgsPredict.java"
public class ArgsPredict {
    public static void main(String[] args) {
        System.out.println(args.length);        // (1)
        System.out.println(args[0]);            // (2)
        System.out.println(args[1]);            // (3)
        System.out.println(args[2] + 1);        // (4)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
3
An
Bình Minh
31
```

- (1) Dấu ngoặc kép gom `Bình Minh` thành một tham số, nên chỉ có 3 tham số.
- (2) `args[0]` là tham số đầu tiên, không phải tên chương trình như trong C.
- (4) Mọi tham số đều là `String`. `"3" + 1` là nối chuỗi, không phải phép cộng. Muốn tính thì dùng `Integer.parseInt(args[2])`.
</details>

### 2. Sửa lỗi

File này biên dịch không lỗi, nhưng khi chạy thì JVM từ chối. Đọc thông báo lỗi và sửa.

```java title="Greeting.java"
public class Greeting {
    public static void main(String args) {
        System.out.println("Xin chào Java");
    }
}
```

<details>
<summary>Lời giải</summary>

JVM tìm đúng chữ ký `main(String[])`. Method `main(String)` là một method hợp lệ nên trình biên dịch không báo gì, nhưng với JVM nó chỉ là một method bình thường trùng tên.

```java
public static void main(String[] args) {
```
</details>

### 3. Tự viết

Viết `buildGreeting`: không có tham số thì chào `bạn`, có tham số thì chào tất cả, ngăn cách bằng dấu phẩy.

```java title="GreetingApp.java"
public class GreetingApp {
    static String buildGreeting(String[] args) {
        return "";    // TODO
    }

    public static void main(String[] args) {
        check("không tham số", "Xin chào bạn!", buildGreeting(new String[0]));
        check("một tên", "Xin chào An!", buildGreeting(new String[]{"An"}));
        check("ba tên", "Xin chào An, Bình, Chi!", buildGreeting(new String[]{"An", "Bình", "Chi"}));
        System.out.println(buildGreeting(args));    // thử chạy với tên của bạn
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Kiểm tra `args.length == 0` trước khi đọc `args[0]`.
- Lấy tên đầu tiên, rồi lặp từ phần tử thứ hai để thêm `", "` vào trước mỗi tên.
</details>

<details>
<summary>Lời giải</summary>

Cách ngắn hơn là `String.join(", ", args)`.

```java
if (args.length == 0) return "Xin chào bạn!";
String names = args[0];
for (int i = 1; i < args.length; i++) {
    names += ", " + args[i];
}
return "Xin chào " + names + "!";
```
</details>

## Tóm tắt 30 giây

> `javac` biên dịch mã nguồn thành bytecode. JVM nạp bytecode, thông dịch và dùng JIT biên dịch phần code chạy nhiều sang mã máy. Bytecode giống nhau trên mọi nền tảng, chỉ JVM là khác, nên Java "viết một lần, chạy mọi nơi". JVM nằm trong JRE (thêm thư viện chuẩn), JRE nằm trong JDK (thêm công cụ phát triển như `javac`).

## Nguồn tham khảo

- [Jenkov: What is Java?](https://jenkov.com/tutorials/java/what-is-java.html)
- [Jenkov: Java Project Overview, Compilation and Execution](https://jenkov.com/tutorials/java/java-project-overview-compilation-and-execution.html)
- [Jenkov: Java Main Method](https://jenkov.com/tutorials/java/main-method.html)
- [Jenkov: Java Core Concepts](https://jenkov.com/tutorials/java/core-concepts.html)
