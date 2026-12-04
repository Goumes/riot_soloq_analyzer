mod kernel;

use std::io::{self, Read, Write};
use std::time::Instant;

fn main() -> io::Result<()> {
    let row_count = std::env::args()
        .nth(1)
        .and_then(|value| value.parse::<usize>().ok())
        .filter(|&value| (1..=100_000).contains(&value))
        .expect("se requieren entre 1 y 100000 filas por solicitud");
    let mut input = io::stdin().lock();
    let mut output = io::stdout().lock();
    let mut packet = vec![0; row_count * 16];
    let mut rows = vec![0.0; row_count * 2];
    output.write_all(&[0])?;
    output.flush()?;

    loop {
        if input.read(&mut packet[..1])? == 0 {
            return Ok(());
        }
        input.read_exact(&mut packet[1..])?;
        for (row, bytes) in rows.iter_mut().zip(packet.chunks_exact(8)) {
            *row = f64::from_le_bytes(bytes.try_into().unwrap());
        }
        let start = Instant::now();
        let stats = kernel::summarize(&rows);
        let nanos = start.elapsed().as_nanos() as u64;
        let mut response = [0; 48];
        for (value, bytes) in stats.iter().zip(response[..40].chunks_exact_mut(8)) {
            bytes.copy_from_slice(&value.to_le_bytes());
        }
        response[40..].copy_from_slice(&nanos.to_le_bytes());
        output.write_all(&response)?;
        output.flush()?;
    }
}
