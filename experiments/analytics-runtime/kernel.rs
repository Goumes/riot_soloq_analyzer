fn quantile(sorted: &[f64], q: f64) -> f64 {
    let position = (sorted.len() - 1) as f64 * q;
    let lower = position.floor() as usize;
    let upper = position.ceil() as usize;
    sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower as f64)
}

pub fn summarize(rows: &[f64]) -> [f64; 5] {
    let mut values: Vec<f64> = rows
        .chunks_exact(2)
        .filter_map(|row| {
            let (offset, gold) = (row[0], row[1]);
            (offset.abs() <= 15.0 && gold.is_finite()).then_some(gold)
        })
        .collect();
    if values.is_empty() {
        return [0.0, f64::NAN, f64::NAN, f64::NAN, f64::NAN];
    }

    values.sort_unstable_by(|a, b| a.partial_cmp(b).unwrap());
    [
        values.len() as f64,
        values.iter().sum::<f64>() / values.len() as f64,
        quantile(&values, 0.5),
        quantile(&values, 0.25),
        quantile(&values, 0.75),
    ]
}
