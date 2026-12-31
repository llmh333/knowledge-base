---
title: "Path và Files"
sidebar_label: Path và Files
description: Path thay cho File, resolve, relativize, normalize, đọc và ghi file bằng một dòng với Files, copy, move, delete, duyệt thư mục với Files.walk, những bẫy khi dùng Files.lines và Files.readAllLines.
tags: [io, nio, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `java.io.File` và `java.nio.file.Path` khác nhau thế nào? Nên dùng cái nào?
- Đọc một file văn bản 5 GB như thế nào để không bị hết bộ nhớ?
- Tại sao phải đóng Stream trả về từ `Files.lines()`?

## Path: đường dẫn tới file hoặc thư mục

`Path` (NIO.2, Java 7) đại diện cho một **đường dẫn**, thay thế cho class cũ `java.io.File`. Tạo một `Path` **không** kiểm tra file có tồn tại hay không.

| Thao tác | Ví dụ | Kết quả |
|---|---|---|
| Tạo | `Path.of("data", "2026", "log.txt")` | `data/2026/log.txt` |
| Nối thêm | `Path.of("/app").resolve("config/app.yml")` | `/app/config/app.yml` |
| Chuẩn hóa | `Path.of("/app/./logs/../config").normalize()` | `/app/config` |
| Đường dẫn tương đối giữa hai path | `Path.of("/app/a").relativize(Path.of("/app/b/c"))` | `../b/c` |
| Thành phần | `getFileName()`, `getParent()`, `getRoot()` | |
| Đường dẫn tuyệt đối | `toAbsolutePath()` | |

`Path.of` (Java 11) và `Paths.get` (Java 7) làm cùng một việc. Ký tự phân cách (`/` hay `\`) tự đúng theo hệ điều hành.

### Vì sao không dùng File?

| `java.io.File` | `java.nio.file.Path` + `Files` |
|---|---|
| `delete()` trả về `false` khi thất bại, **không nói lý do** | `Files.delete()` ném exception cụ thể: `NoSuchFileException`, `DirectoryNotEmptyException`, `AccessDeniedException` |
| Không có copy, move có thay thế | `Files.copy`, `Files.move` với nhiều tùy chọn |
| Hỗ trợ symbolic link và thuộc tính file kém | Hỗ trợ đầy đủ |
| Liệt kê thư mục lớn chậm, trả về cả mảng | `Files.list`, `Files.walk` trả về Stream, xử lý lười |

Hai class chuyển đổi qua lại được: `file.toPath()` và `path.toFile()`.

## Files: thao tác với file bằng một dòng

```java title="FilesDemo.java"
import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryNotEmptyException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

public class FilesDemo {
    public static void main(String[] args) throws IOException {
        Path root = Files.createTempDirectory("files-demo");
        try {
            // Tạo thư mục lồng nhau (không lỗi nếu đã tồn tại)
            Path logs = Files.createDirectories(root.resolve("app/logs"));

            // Ghi và đọc cả file bằng một dòng (Java 11+), mặc định UTF-8
            Path config = root.resolve("app/config.txt");
            Files.writeString(config, "port=8080\nmode=dev\n");
            System.out.println(Files.readString(config).strip().replace('\n', ' '));

            // Ghi thêm vào cuối file
            Files.writeString(config, "debug=true\n", StandardOpenOption.APPEND);
            List<String> lines = Files.readAllLines(config);       // cả file vào bộ nhớ: chỉ cho file nhỏ
            System.out.println(lines);

            // File lớn: đọc lười từng dòng, PHẢI đóng Stream
            Path log = logs.resolve("app.log");
            Files.write(log, Stream.iterate(1, i -> i + 1).limit(1000).map(i -> (i % 10 == 0 ? "ERROR " : "INFO ") + i).toList());
            try (Stream<String> stream = Files.lines(log)) {
                System.out.println("số dòng ERROR: " + stream.filter(l -> l.startsWith("ERROR")).count());
            }
            try (BufferedReader reader = Files.newBufferedReader(log, StandardCharsets.UTF_8)) {
                System.out.println("dòng đầu: " + reader.readLine());
            }

            // Copy và move
            Path backup = root.resolve("app/config.bak");
            Files.copy(config, backup);
            try {
                Files.copy(config, backup);                        // đích đã tồn tại
            } catch (FileAlreadyExistsException e) {
                System.out.println("đã tồn tại: " + root.relativize(Path.of(e.getFile())));
            }
            Files.copy(config, backup, StandardCopyOption.REPLACE_EXISTING);
            Files.move(backup, logs.resolve("config.bak"), StandardCopyOption.REPLACE_EXISTING);

            // Thông tin file
            System.out.println("tồn tại? " + Files.exists(config) + ", kích thước " + Files.size(config) + " byte, thư mục? " + Files.isDirectory(logs));

            // Duyệt cây thư mục
            try (Stream<Path> all = Files.walk(root)) {
                all.filter(Files::isRegularFile).map(root::relativize).sorted().forEach(p -> System.out.println("  " + p));
            }

            // Xóa thư mục không rỗng: lỗi
            try {
                Files.delete(logs);
            } catch (DirectoryNotEmptyException e) {
                System.out.println("không xóa được: thư mục không rỗng");
            }
        } finally {
            // Xóa đệ quy: file con trước, thư mục cha sau (sắp xếp ngược)
            try (Stream<Path> all = Files.walk(root)) {
                all.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
            System.out.println("đã dọn dẹp: " + !Files.exists(root));
        }
    }
}
```

## Những method hay dùng

| Nhóm | Method |
|---|---|
| Đọc | `readString`, `readAllLines`, `readAllBytes` (cả file), `lines` (lười), `newBufferedReader`, `newInputStream` |
| Ghi | `writeString`, `write`, `newBufferedWriter`, `newOutputStream` (kèm `StandardOpenOption`: `APPEND`, `CREATE_NEW`, `TRUNCATE_EXISTING`) |
| Tạo | `createFile`, `createDirectory`, `createDirectories`, `createTempFile`, `createTempDirectory` |
| Copy, move, xóa | `copy`, `move` (kèm `REPLACE_EXISTING`, `ATOMIC_MOVE`), `delete`, `deleteIfExists` |
| Kiểm tra | `exists`, `isRegularFile`, `isDirectory`, `isReadable`, `size`, `getLastModifiedTime` |
| Duyệt | `list` (một cấp), `walk` (đệ quy), `find` (đệ quy có điều kiện), `walkFileTree` (kiểm soát chi tiết bằng visitor) |

:::caution[Bẫy phỏng vấn]
- **`readAllLines`/`readString`/`readAllBytes` nạp cả file vào bộ nhớ.** File vài GB sẽ gây `OutOfMemoryError`. Với file lớn, dùng `Files.lines()` hoặc `newBufferedReader()` để xử lý từng dòng.
- **Stream từ `Files.lines()`, `Files.list()`, `Files.walk()` giữ file hoặc thư mục đang mở.** Phải đóng bằng try-with-resources, nếu không sẽ rò rỉ file handle. Đây là trường hợp hiếm hoi một Stream của Stream API cần được đóng.
- **`Files.delete()` không xóa được thư mục không rỗng.** Phải xóa các file con trước, ví dụ duyệt bằng `Files.walk` rồi sắp xếp ngược như trong demo.
- **Kiểm tra `exists()` rồi mới tạo file là check-then-act**: giữa hai lời gọi, tiến trình khác có thể đã tạo file. Dùng `createFile` hoặc `StandardOpenOption.CREATE_NEW`, chúng kiểm tra và tạo trong một thao tác nguyên tử, ném `FileAlreadyExistsException` nếu đã có.
- **Đường dẫn do người dùng gửi lên** (tên file upload) có thể chứa `../` để thoát ra ngoài thư mục cho phép (path traversal). Hãy `normalize()` rồi kiểm tra kết quả vẫn `startsWith` thư mục gốc.
:::

## Tự kiểm tra

<details>
<summary>Đếm số dòng chứa chữ "ERROR" trong một file log 10 GB thế nào?</summary>

`try (Stream<String> lines = Files.lines(path)) { return lines.filter(l -> l.contains("ERROR")).count(); }`. `Files.lines` đọc lười từng dòng qua buffer nên bộ nhớ dùng gần như không đổi. Không dùng `readAllLines`.
</details>

<details>
<summary>Path.of("/uploads").resolve(userFileName) với userFileName = "../etc/passwd" cho ra gì?</summary>

`/uploads/../etc/passwd`, và sau khi `normalize()` là `/etc/passwd`, nằm ngoài thư mục `uploads`. Đây là lỗ hổng path traversal. Phải chuẩn hóa rồi kiểm tra `result.startsWith(Path.of("/uploads"))`, hoặc chỉ dùng phần tên file (`getFileName()`), hoặc tự sinh tên file mới.
</details>

## Tóm tắt 30 giây

> `Path` đại diện cho đường dẫn và thay thế `java.io.File`. Các thao tác `resolve`, `normalize`, `relativize` làm việc với đường dẫn mà không cần file tồn tại. Class `Files` đọc và ghi file bằng một dòng (`readString`, `writeString`), copy, move, xóa, và báo lỗi bằng exception cụ thể. `readAllLines` nạp cả file vào bộ nhớ, nên với file lớn hãy dùng `Files.lines` hoặc `newBufferedReader`. Stream trả về từ `lines`, `list`, `walk` phải được đóng.

## Nguồn tham khảo

- [Jenkov: Java NIO Path](https://jenkov.com/tutorials/java-nio/path.html)
- [Jenkov: Java NIO Files](https://jenkov.com/tutorials/java-nio/files.html)
