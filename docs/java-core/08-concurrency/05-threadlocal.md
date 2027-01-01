---
title: "ThreadLocal"
description: Mỗi thread một bản sao riêng của biến, cách ThreadLocal lưu dữ liệu bên trong, rò rỉ dữ liệu và bộ nhớ khi dùng với thread pool, ứng dụng trong Spring, ScopedValue.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- `ThreadLocal` là gì? Dùng trong trường hợp nào?
- Dùng `ThreadLocal` với thread pool có vấn đề gì?
- Spring dùng `ThreadLocal` ở đâu?

## Bản chất: mỗi thread một bản riêng

`ThreadLocal<T>` cho phép mỗi thread có **bản sao riêng** của một biến. Thread A đặt giá trị gì thì chỉ thread A đọc được. Vì không chia sẻ, nên không cần đồng bộ.

**Bên trong:** dữ liệu không nằm trong object `ThreadLocal`, mà nằm trong **chính object `Thread`**. Mỗi `Thread` có một map riêng (`ThreadLocalMap`), với key là object `ThreadLocal` và value là giá trị của thread đó. `threadLocal.get()` thực chất là "lấy map của thread hiện tại, tra theo key là `threadLocal` này".

## Các trường hợp dùng

- **Lưu ngữ cảnh của request** để không phải truyền qua mọi tầng method: user đang đăng nhập, request id để ghi log, tenant id.
- **Object không thread-safe nhưng tốn chi phí tạo**: ví dụ `SimpleDateFormat` (nay nên dùng `DateTimeFormatter`, vốn đã immutable và thread-safe).
- **Spring dùng rất nhiều**: `SecurityContextHolder` (user hiện tại), `TransactionSynchronizationManager` (transaction và connection hiện tại gắn với thread), `RequestContextHolder`, MDC của logging (`MDC.put("requestId", ...)`).

```java title="ThreadLocalDemo.java"
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class ThreadLocalDemo {
    // Ngữ cảnh người dùng của request hiện tại
    static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();
    // Giá trị khởi tạo riêng cho từng thread
    static final ThreadLocal<StringBuilder> BUFFER = ThreadLocal.withInitial(StringBuilder::new);

    static void handleRequest(String user, boolean cleanUp) {
        CURRENT_USER.set(user);
        try {
            service();                 // không cần truyền user làm tham số
        } finally {
            if (cleanUp) CURRENT_USER.remove();  // LUÔN dọn dẹp khi dùng thread pool
        }
    }

    static void service() {
        System.out.println(Thread.currentThread().getName() + " xử lý cho " + CURRENT_USER.get());
    }

    public static void main(String[] args) throws InterruptedException {
        // Pool chỉ có 1 thread để thấy rõ thread được dùng lại
        ExecutorService pool = Executors.newSingleThreadExecutor();

        pool.submit(() -> handleRequest("an", false));          // QUÊN remove
        pool.submit(() -> System.out.println("request sau thấy user: " + CURRENT_USER.get())); // "an": rò rỉ!

        pool.submit(() -> handleRequest("bình", true));         // có remove
        pool.submit(() -> System.out.println("request sau thấy user: " + CURRENT_USER.get())); // null

        pool.submit(() -> System.out.println("buffer: " + BUFFER.get().append("x")));
        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
    }
}
```

:::caution[Bẫy thường gặp: ThreadLocal với thread pool]
Thread trong pool **không bao giờ chết**, mà được dùng lại cho request tiếp theo. Nếu không gọi `remove()`:
- **Rò rỉ dữ liệu**: request sau (có thể của người dùng khác) đọc phải thông tin của request trước. Với dữ liệu xác thực, đây là lỗi bảo mật nghiêm trọng.
- **Rò rỉ bộ nhớ**: value bị thread giữ lại mãi. Key trong `ThreadLocalMap` là weak reference, nhưng **value là strong reference**, nên không được giải phóng khi thread còn sống.

Luôn đặt `remove()` trong `finally`. Các framework như Spring làm việc này giúp bạn với các `ThreadLocal` của chúng (ví dụ `SecurityContextHolder` được dọn sau mỗi request).
:::

## InheritableThreadLocal

`InheritableThreadLocal` copy giá trị từ thread cha sang thread con **lúc thread con được tạo**. Nhưng với thread pool, thread được tạo một lần rồi dùng lại, nên giá trị copy được sẽ cũ, không đáng tin. Khi chuyển việc sang thread khác (ví dụ `@Async`), cần chủ động truyền ngữ cảnh (Spring có `TaskDecorator` cho việc này).

## Virtual thread và ScopedValue

`ThreadLocal` vẫn chạy với virtual thread, nhưng vì có thể có hàng triệu virtual thread, mỗi cái giữ một bản sao sẽ tốn bộ nhớ. Java đang phát triển **`ScopedValue`** (preview từ Java 21) để thay thế cho trường hợp "truyền ngữ cảnh xuống các method được gọi": giá trị immutable, chỉ tồn tại trong một phạm vi, và tự biến mất khi ra khỏi phạm vi đó, nên không cần `remove()`.

## Tự kiểm tra

<details>
<summary>ThreadLocal có giải quyết được race condition trên một object dùng chung không?</summary>

Không. `ThreadLocal` tránh race condition bằng cách **không chia sẻ**: mỗi thread có object riêng. Nếu bạn đặt **cùng một object** vào `ThreadLocal` của nhiều thread, các thread vẫn dùng chung object đó và vẫn có race condition.
</details>

<details>
<summary>Trong Spring, đánh dấu một method là @Async thì code bên trong có đọc được SecurityContextHolder.getContext() của request gốc không?</summary>

Mặc định là không, vì `@Async` chạy trên thread khác, mà ngữ cảnh bảo mật nằm trong `ThreadLocal` của thread xử lý request. Cần cấu hình truyền ngữ cảnh (ví dụ `DelegatingSecurityContextAsyncTaskExecutor` hoặc chế độ `MODE_INHERITABLETHREADLOCAL`).
</details>

## Thực hành

### 1. Đoán kết quả



```java title="LocalPredict.java"
public class LocalPredict {
    static final ThreadLocal<Integer> COUNT = ThreadLocal.withInitial(() -> 100);
    static final ThreadLocal<String> NAME = new ThreadLocal<>();
    static final InheritableThreadLocal<String> ROLE = new InheritableThreadLocal<>();

    static void show(String tag) {
        System.out.println(tag + " " + COUNT.get() + " " + NAME.get() + " " + ROLE.get());
    }

    public static void main(String[] args) throws InterruptedException {
        COUNT.set(COUNT.get() + 1);
        NAME.set("an");
        ROLE.set("admin");
        show("main:");                         // (1)
        Thread t = new Thread(() -> {
            show("con:");                      // (2)
            COUNT.set(5);
            ROLE.set("khách");
        });
        t.start();
        t.join();
        show("main:");                         // (3)
        COUNT.remove();
        NAME.remove();
        show("main:");                         // (4)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
main: 101 an admin
con: 100 null admin
main: 101 an admin
main: 100 null admin
```

- (2) Thread con có bản riêng: `COUNT` bắt đầu lại từ giá trị khởi tạo, `NAME` chưa có. Chỉ `InheritableThreadLocal` được chép từ thread cha lúc thread con được **tạo**.
- (3) Thread con sửa bản của nó, `main` không bị ảnh hưởng.
- (4) Sau `remove()`, lần `get()` tiếp theo tính lại giá trị khởi tạo.
</details>

### 2. Sửa lỗi

Tên người dùng được đặt ở thread nhận request, nhưng việc chạy nền lại ghi log là `null`.

```java title="LostContext.java"
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LostContext {
    static final ThreadLocal<String> USER = new ThreadLocal<>();

    static void sendEmail() { System.out.println("Gửi email thay cho: " + USER.get()); }

    public static void main(String[] args) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(1)) {
            USER.set("an");
            pool.submit(LostContext::sendEmail).get();
            USER.remove();
        }
    }
}
```

<details>
<summary>Lời giải</summary>

`ThreadLocal` gắn với thread, mà việc này chạy trên thread khác. Phải đọc giá trị ở thread gọi, rồi đặt lại ở thread chạy, và dọn khi xong. Dùng `InheritableThreadLocal` không giải quyết được với thread pool, vì giá trị chỉ được chép lúc tạo thread, không phải lúc giao việc.

```java
String user = USER.get();          // đọc ở thread gọi
pool.submit(() -> {
    USER.set(user);                // đặt lại ở thread chạy
    try {
        sendEmail();
    } finally {
        USER.remove();
    }
}).get();
```
</details>

### 3. Tự viết

Viết `RequestContext` dùng với try-with-resources: tự dọn khi kết thúc, và khi lồng nhau thì khôi phục giá trị bên ngoài.

```java title="ContextDemo.java"
public class ContextDemo {
    static final class RequestContext implements AutoCloseable {
        private static final ThreadLocal<RequestContext> CURRENT = new ThreadLocal<>();
        private final String user;
        private final RequestContext previous;

        private RequestContext(String user, RequestContext previous) {
            this.user = user;
            this.previous = previous;
        }
        static RequestContext open(String user) { return new RequestContext(user, null); }   // TODO
        static String user() { return ""; }                                                  // TODO: "ẩn danh" khi chưa có
        @Override public void close() { }                                                    // TODO
    }

    public static void main(String[] args) {
        check("chưa mở", "ẩn danh", RequestContext.user());
        try (RequestContext a = RequestContext.open("an")) {
            check("đang mở", "an", RequestContext.user());
            try (RequestContext b = RequestContext.open("hệ thống")) {
                check("lồng bên trong", "hệ thống", RequestContext.user());
            }
            check("khôi phục giá trị ngoài", "an", RequestContext.user());
        }
        check("đã dọn", "ẩn danh", RequestContext.user());
        try (RequestContext c = RequestContext.open("lỗi")) {
            throw new IllegalStateException();
        } catch (IllegalStateException e) {
            check("vẫn dọn khi có exception", "ẩn danh", RequestContext.user());
        }
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Khi `open`, nhớ lại context đang có. Khi `close`, đặt lại nó, hoặc `remove()` nếu trước đó không có gì.
</details>

<details>
<summary>Lời giải</summary>

Bên gọi không thể quên dọn, vì try-with-resources làm thay. Đây cũng là ý tưởng của `ScopedValue` trong các bản Java mới.

```java
private RequestContext(String user, RequestContext previous) {
    this.user = user;
    this.previous = previous;
}
static RequestContext open(String user) {
    RequestContext ctx = new RequestContext(user, CURRENT.get());
    CURRENT.set(ctx);
    return ctx;
}
static String user() {
    RequestContext ctx = CURRENT.get();
    return ctx == null ? "ẩn danh" : ctx.user;
}
@Override public void close() {
    if (previous == null) CURRENT.remove();
    else CURRENT.set(previous);
}
```
</details>

## Tóm tắt 30 giây

> `ThreadLocal` cho mỗi thread một bản sao riêng của biến. Dữ liệu thực ra nằm trong map của chính object `Thread`. Dùng để lưu ngữ cảnh request (user, transaction, request id cho log), và Spring dùng nó cho `SecurityContextHolder` và quản lý transaction. Với thread pool, thread được dùng lại, nên phải gọi `remove()` trong `finally` để tránh rò rỉ dữ liệu sang request khác và rò rỉ bộ nhớ.

## Nguồn tham khảo

- [Jenkov: Java ThreadLocal](https://jenkov.com/tutorials/java-concurrency/threadlocal.html)
