---
title: "Dynamic proxy"
description: Proxy pattern, tạo dynamic proxy với Proxy.newProxyInstance và InvocationHandler, tự viết @Transactional tối giản, JDK proxy và CGLIB, bẫy self-invocation của Spring @Transactional.
tags: [reflection, spring, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Dynamic proxy là gì? Spring dùng nó ở đâu?
- JDK dynamic proxy và CGLIB proxy khác nhau thế nào?
- Tại sao gọi một method `@Transactional` từ method khác **trong cùng class** thì transaction không hoạt động?
- Tại sao `@Transactional` trên method `private` không có tác dụng?

## Bản chất: một object "đứng thay" object thật

**Proxy** là một object có **cùng interface** với object thật, nhận mọi lời gọi thay cho object thật, làm thêm việc gì đó **trước và sau**, rồi chuyển lời gọi cho object thật.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy của OrderService
  participant S as OrderService thật
  C->>P: placeOrder()
  P->>P: mở transaction
  P->>S: placeOrder()
  S-->>P: kết quả / exception
  P->>P: commit hoặc rollback
  P-->>C: kết quả
```

Viết proxy bằng tay cho từng class thì rất mệt. **Dynamic proxy** tạo class proxy **lúc chạy**, cho một interface bất kỳ. Mọi lời gọi method trên proxy đều đi vào **một chỗ duy nhất**: method `invoke` của `InvocationHandler`.

## JDK dynamic proxy

```java
Object proxy = Proxy.newProxyInstance(
        classLoader,                         // class loader để nạp class proxy được sinh ra
        new Class<?>[] { OrderService.class },  // các interface proxy sẽ cài đặt
        handler);                            // InvocationHandler: xử lý MỌI lời gọi

interface InvocationHandler {
    Object invoke(Object proxy, Method method, Object[] args) throws Throwable;
}
```

## Ví dụ: tự viết @Transactional và đo thời gian

```java title="DynamicProxyDemo.java"
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

public class DynamicProxyDemo {
    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.METHOD)
    @interface Transactional { }

    interface OrderService {
        @Transactional void placeOrder(String item);
        String findOrder(long id);
        @Transactional void placeTwoOrders();
    }

    static class OrderServiceImpl implements OrderService {
        public void placeOrder(String item) {
            if (item.isBlank()) throw new IllegalArgumentException("thiếu tên sản phẩm");
            System.out.println("    lưu đơn: " + item);
        }
        public String findOrder(long id) { return "đơn #" + id; }
        public void placeTwoOrders() {
            placeOrder("sách");        // this.placeOrder(): gọi THẲNG object thật, KHÔNG qua proxy
            placeOrder("bút");
        }
    }

    // Một handler dùng cho MỌI interface: đây là ý tưởng của AOP
    static class TransactionHandler implements InvocationHandler {
        private final Object target;
        TransactionHandler(Object target) { this.target = target; }

        @Override
        public Object invoke(Object proxy, Method method, Object[] args) throws Throwable {
            boolean tx = method.isAnnotationPresent(Transactional.class);
            long start = System.nanoTime();
            if (tx) System.out.println("  [proxy] BEGIN transaction cho " + method.getName());
            try {
                Object result = method.invoke(target, args);      // chuyển lời gọi cho object thật
                if (tx) System.out.println("  [proxy] COMMIT");
                return result;
            } catch (InvocationTargetException e) {
                if (tx) System.out.println("  [proxy] ROLLBACK vì " + e.getCause().getMessage());
                throw e.getCause();                               // ném lại exception gốc
            } finally {
                System.out.printf("  [proxy] %s mất %d µs%n", method.getName(), (System.nanoTime() - start) / 1000);
            }
        }
    }

    @SuppressWarnings("unchecked")
    static <T> T withTransaction(T target, Class<T> iface) {
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, new TransactionHandler(target));
    }

    public static void main(String[] args) {
        OrderService service = withTransaction(new OrderServiceImpl(), OrderService.class);
        System.out.println("class của proxy: " + service.getClass().getSimpleName());   // $Proxy0...

        System.out.println("1) gọi method có @Transactional:");
        service.placeOrder("laptop");

        System.out.println("2) method không có @Transactional:");
        System.out.println("    " + service.findOrder(42));

        System.out.println("3) exception thì rollback:");
        try {
            service.placeOrder(" ");
        } catch (IllegalArgumentException e) {
            System.out.println("    controller nhận lỗi: " + e.getMessage());
        }

        System.out.println("4) self-invocation: placeOrder bên trong KHÔNG đi qua proxy:");
        service.placeTwoOrders();   // chỉ có 1 BEGIN cho placeTwoOrders, không có cho từng placeOrder
    }
}
```

Lưu ý ở trường hợp 4: `placeTwoOrders` gọi `placeOrder` qua `this`, mà `this` là **object thật** chứ không phải proxy, nên proxy không hề biết có lời gọi đó.

## JDK proxy và CGLIB

JDK dynamic proxy chỉ tạo được proxy cho **interface**. Muốn proxy một **class** không có interface, phải tạo một **lớp con** lúc chạy, bằng thư viện sinh bytecode như **CGLIB** hoặc **ByteBuddy**.

| | JDK dynamic proxy | CGLIB / ByteBuddy |
|---|---|---|
| Cách làm | Cài đặt interface | **Kế thừa** class (tạo lớp con) |
| Yêu cầu | Phải có interface | Class và method **không được `final`** |
| Proxy được | Method của interface | Method `public`/`protected` không `final`, không `static` |
| Spring dùng khi | Bean có interface và cấu hình dùng JDK proxy | **Mặc định trong Spring Boot 2+** (`proxyTargetClass = true`) |

Đây là lý do một số framework yêu cầu class không `final`. Kotlin mặc định mọi class là `final`, nên có plugin `kotlin-spring` để tự mở các class có annotation của Spring.

## Spring dùng proxy ở đâu?

- `@Transactional`: mở transaction, commit hoặc rollback.
- `@Cacheable`: kiểm tra cache trước khi gọi method thật.
- `@Async`: chuyển lời gọi sang thread khác.
- `@PreAuthorize`: kiểm tra quyền trước khi gọi.
- Spring Data JPA: bạn chỉ viết **interface** `UserRepository extends JpaRepository`, và Spring tạo một JDK dynamic proxy cài đặt interface đó.
- Hibernate: lazy loading dùng proxy của entity, chỉ truy vấn database khi bạn thật sự truy cập dữ liệu.

:::caution[Bẫy phỏng vấn: self-invocation]
Vì `@Transactional` hoạt động **nhờ proxy**, mọi cách gọi không đi qua proxy đều **mất transaction**:

1. **Gọi method trong cùng class** (`this.placeOrder()`): đi thẳng vào object thật, như trường hợp 4 ở trên. Đây là lỗi kinh điển.
2. **Method `private`** (và với CGLIB là cả method `final`): proxy là lớp con nên không override được, annotation bị bỏ qua.
3. **Object tự tạo bằng `new`**, không lấy từ Spring container: không có proxy nào cả.

Cách sửa thường dùng: tách method cần transaction sang một bean khác rồi inject vào. Hoặc tự inject chính bean đó (`@Lazy` self-injection), hoặc dùng `TransactionTemplate`.
:::

## Tự kiểm tra

<details>
<summary>Một exception được ném ra trong method thật. Nếu InvocationHandler chỉ viết throw e (với e là InvocationTargetException), bên gọi sẽ nhận được exception gì?</summary>

Bên gọi nhận được `UndeclaredThrowableException` (nếu exception đó không được interface khai báo), bọc ngoài `InvocationTargetException`, và exception thật nằm sâu bên trong. Handler nên ném lại `e.getCause()` để bên gọi nhận đúng exception gốc, như trong demo.
</details>

<details>
<summary>Gọi service.getClass() trên một bean @Service có @Transactional trong Spring Boot thường in ra gì?</summary>

Một tên dạng `OrderService$$SpringCGLIB$$0` (hoặc `$$EnhancerBySpringCGLIB$$` ở bản cũ): đó là lớp con do CGLIB sinh ra, không phải class bạn viết. Đây là dấu hiệu bean đang được bọc bởi proxy.
</details>

## Tóm tắt 30 giây

> Proxy là object cùng kiểu đứng thay object thật, làm thêm việc trước và sau mỗi lời gọi. JDK dynamic proxy dùng `Proxy.newProxyInstance` và `InvocationHandler` để tạo proxy cho interface lúc chạy. Muốn proxy class thì dùng CGLIB hoặc ByteBuddy để tạo lớp con, nên class và method không được `final`. Spring dùng proxy cho `@Transactional`, `@Cacheable`, `@Async` và Spring Data repository. Vì vậy gọi method trong cùng class, method `private`, hay object tạo bằng `new` đều không đi qua proxy, và annotation mất tác dụng.

## Nguồn tham khảo

- [Jenkov: Java Reflection - Dynamic Proxies](https://jenkov.com/tutorials/java-reflection/dynamic-proxies.html)
