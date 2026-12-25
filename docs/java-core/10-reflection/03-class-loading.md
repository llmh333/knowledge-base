---
title: "Class loading"
description: Ba bước nạp class (loading, linking, initialization), khi nào class được khởi tạo, phân cấp class loader và cơ chế ủy quyền cho cha, danh tính của class gồm tên và class loader, Class.forName và loadClass, nạp lại class và rò rỉ Metaspace.
tags: [reflection, jvm, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Class được nạp vào JVM như thế nào?
- Có những class loader nào? Cơ chế parent delegation là gì? Tại sao cần nó?
- `Class.forName()` và `ClassLoader.loadClass()` khác nhau thế nào?
- Tại sao có thể gặp `ClassCastException` dù hai class cùng tên?

## Ba bước nạp class

JVM **không** nạp mọi class ngay khi khởi động, mà nạp **lười**: chỉ khi class được dùng lần đầu.

```mermaid
flowchart LR
  A["Loading<br/>đọc bytecode, tạo object Class"] --> B["Linking"]
  subgraph B["Linking"]
    direction TB
    B1["Verify<br/>kiểm tra bytecode hợp lệ, an toàn"] --> B2["Prepare<br/>cấp bộ nhớ cho biến static, gán giá trị mặc định"] --> B3["Resolve<br/>đổi tham chiếu tượng trưng thành tham chiếu thật"]
  end
  B --> C["Initialization<br/>chạy khối static và gán giá trị cho biến static"]
```

1. **Loading**: class loader tìm file `.class` (trong thư mục, file JAR, qua mạng...), đọc bytecode và tạo object `Class` tương ứng.
2. **Linking**: kiểm tra bytecode (verify), cấp bộ nhớ cho các biến `static` với giá trị mặc định (prepare), và đổi tham chiếu dạng tên sang tham chiếu thật (resolve, có thể làm lười).
3. **Initialization**: chạy các khối `static { }` và phép gán biến `static`, theo thứ tự viết trong code. JVM đảm bảo bước này **chỉ chạy một lần và thread-safe**.

### Khi nào class được khởi tạo?

Class được **khởi tạo** (initialization) khi lần đầu: tạo object bằng `new`, gọi method `static`, đọc hoặc ghi biến `static` (trừ hằng số lúc biên dịch), khởi tạo lớp con, hoặc gọi `Class.forName(name)`. Class **không** bị khởi tạo khi chỉ khai báo biến kiểu đó, dùng `Xxx.class`, hay đọc một hằng số `static final` kiểu nguyên thủy hoặc `String` (giá trị đã được chép thẳng vào nơi dùng lúc biên dịch).

Tính chất lười và thread-safe này là nền tảng của **holder idiom** để tạo singleton (xem bài [synchronized và volatile](../07-concurrency/04-synchronized-volatile.md)).

## Phân cấp class loader

| Class loader | Nạp | Ví dụ |
|---|---|---|
| **Bootstrap** | Class lõi của JDK (module `java.base`). Viết bằng C++, trong Java hiển thị là `null` | `String`, `Object`, `ArrayList` |
| **Platform** (Java 9+, trước đây là Extension) | Các module khác của JDK | `java.sql.Connection` |
| **Application** (System) | Class của ứng dụng, trong classpath | Code của bạn, các thư viện trong JAR |
| **Custom** | Do ứng dụng hoặc framework tự tạo | Tomcat (mỗi web app một loader), Spring DevTools, plugin |

### Parent delegation: hỏi cha trước

Khi được yêu cầu nạp một class, class loader **giao cho class loader cha trước**. Chỉ khi cha (và ông...) không tìm thấy, nó mới tự tìm.

Tại sao?
- **An toàn**: bạn không thể viết một class `java.lang.String` giả để thay thế class thật, vì yêu cầu nạp luôn đi lên Bootstrap trước, và Bootstrap đã có `String` thật.
- **Duy nhất**: class lõi chỉ được nạp **một lần**, bởi một loader, nên mọi nơi dùng chung cùng một `String`.

## Danh tính của class: tên cộng class loader

Trong JVM, một class được xác định bởi **tên đầy đủ cộng với class loader đã nạp nó**. Cùng một file `.class`, nạp bởi hai loader khác nhau, tạo ra **hai class khác nhau**. Ép kiểu giữa chúng sẽ ném `ClassCastException`, với thông báo khó hiểu kiểu "`com.x.User` cannot be cast to `com.x.User`".

```java title="ClassLoadingDemo.java"
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.stream.Stream;
import javax.tools.ToolProvider;

public class ClassLoadingDemo {
    static class Config {
        static { System.out.println("  [Config] khối static chạy: class được khởi tạo"); }
        static final int CONSTANT = 42;          // hằng số lúc biên dịch: đọc không làm khởi tạo class
        static int counter = 0;
    }

    public static void main(String[] args) throws Exception {
        // Phân cấp class loader
        System.out.println("String:     " + String.class.getClassLoader());              // null = Bootstrap
        System.out.println("Connection: " + java.sql.Connection.class.getClassLoader().getName());  // platform
        System.out.println("cha của platform: " + ClassLoader.getPlatformClassLoader().getParent());

        // Khởi tạo lười
        System.out.println("1) dùng Config.class và hằng số:");
        Class<?> c = Config.class;
        int k = Config.CONSTANT;
        System.out.println("  chưa thấy khối static chạy");
        System.out.println("2) đọc biến static thường:");
        int n = Config.counter;
        System.out.println("3) đọc lần nữa: khối static không chạy lại");
        n = Config.counter;

        // Cùng một file .class, hai class loader → hai class khác nhau
        Path dir = Files.createTempDirectory("cl-demo");
        try {
            Path src = dir.resolve("Plugin.java");
            Files.writeString(src, "public class Plugin { public String hello() { return \"xin chào từ plugin\"; } }");
            ToolProvider.getSystemJavaCompiler().run(null, null, null, src.toString());   // biên dịch lúc chạy

            URL[] path = { dir.toUri().toURL() };
            try (URLClassLoader loaderA = new URLClassLoader(path, null);
                 URLClassLoader loaderB = new URLClassLoader(path, null)) {
                Class<?> a = loaderA.loadClass("Plugin");
                Class<?> b = loaderB.loadClass("Plugin");
                Object pluginA = a.getConstructor().newInstance();
                System.out.println(a.getMethod("hello").invoke(pluginA));
                System.out.println("cùng tên? " + a.getName().equals(b.getName()) + ", cùng class? " + (a == b));
                try {
                    b.cast(pluginA);                 // ép object của class A sang class B
                } catch (ClassCastException e) {
                    System.out.println("ClassCastException: Plugin không ép sang Plugin được!");
                }
            }
        } finally {
            try (Stream<Path> files = Files.walk(dir)) {
                files.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
        }
    }
}
```

## Class.forName và loadClass

| | `Class.forName(name)` | `classLoader.loadClass(name)` |
|---|---|---|
| Nạp class | Có | Có |
| **Khởi tạo** (chạy khối `static`) | **Có** | **Không**, chỉ nạp và có thể link |
| Dùng loader | Loader của class gọi nó | Loader được chỉ định |

Ngày xưa phải viết `Class.forName("com.mysql.cj.jdbc.Driver")` trước khi kết nối database: mục đích chính là **chạy khối static** của driver, nơi nó tự đăng ký với `DriverManager`. Từ JDBC 4.0, driver tự đăng ký qua cơ chế `ServiceLoader` (file `META-INF/services` trong JAR), nên dòng này không còn cần thiết.

## Nạp lại class và rò rỉ bộ nhớ

Một class đã nạp **không thể nạp lại** bởi cùng một loader. Muốn "nạp lại" code mới (hot reload), phải tạo **class loader mới** và bỏ loader cũ. Class chỉ bị giải phóng khỏi **Metaspace** khi chính class loader của nó không còn ai tham chiếu tới.

- **Spring Boot DevTools** dùng hai loader: một cho thư viện (không đổi), một cho code của bạn. Khi code thay đổi, chỉ loader thứ hai bị bỏ đi và tạo lại, nên khởi động lại nhanh hơn.
- **Rò rỉ class loader**: trong Tomcat, mỗi lần deploy lại web app là tạo loader mới. Nếu còn một tham chiếu tới object của web app cũ (một thread chưa dừng, một `ThreadLocal` chưa xóa, một driver JDBC chưa hủy đăng ký), cả loader cũ cùng mọi class của nó không được giải phóng. Sau vài lần deploy sẽ gặp `OutOfMemoryError: Metaspace`.

:::caution[Bẫy phỏng vấn]
- `ClassNotFoundException` (checked) xảy ra khi bạn **chủ động** nạp class theo tên (`Class.forName`) mà không tìm thấy. `NoClassDefFoundError` (Error) xảy ra khi class **có lúc biên dịch nhưng thiếu lúc chạy** (thiếu JAR trong classpath), hoặc khi khối static của class đó từng ném exception.
- Exception trong khối `static` làm class **không bao giờ dùng được nữa**: lần đầu ném `ExceptionInInitializerError`, các lần sau ném `NoClassDefFoundError`.
:::

## Tự kiểm tra

<details>
<summary>Bạn viết một class tên java.lang.String và đặt vào classpath. JVM có dùng class của bạn không?</summary>

Không. Theo parent delegation, yêu cầu nạp `java.lang.String` được chuyển lên Bootstrap loader trước, và Bootstrap đã có class `String` thật. Ngoài ra, JVM cấm nạp class thuộc package `java.*` từ loader không phải Bootstrap (`SecurityException`).
</details>

<details>
<summary>Đọc Config.CONSTANT (static final int = 42) có làm khối static của Config chạy không?</summary>

Không. Hằng số kiểu nguyên thủy hoặc `String` được trình biên dịch chép thẳng giá trị 42 vào nơi dùng, nên lúc chạy không cần đụng tới class `Config`. Nếu hằng số là kết quả của một lời gọi method (`static final int X = compute();`) thì đọc nó sẽ làm class được khởi tạo.
</details>

## Tóm tắt 30 giây

> Class được nạp lười, khi dùng lần đầu, qua ba bước: loading (đọc bytecode), linking (verify, prepare, resolve), initialization (chạy khối static, đảm bảo một lần và thread-safe). Có ba class loader chính: Bootstrap, Platform, Application. Theo parent delegation, mỗi loader hỏi cha trước, để class lõi an toàn và duy nhất. Class được xác định bởi tên cộng loader, nên cùng tên mà khác loader vẫn ném `ClassCastException`. `Class.forName` nạp và khởi tạo class, `loadClass` chỉ nạp. Không giải phóng được loader cũ là nguyên nhân của rò rỉ Metaspace.

## Nguồn tham khảo

- [Jenkov: Java Reflection - Dynamic Class Loading and Reloading](https://jenkov.com/tutorials/java-reflection/dynamic-class-loading-reloading.html)
