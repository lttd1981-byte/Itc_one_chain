module contractsitc_onchain_resume::job_manager {
    use std::string::{Self, String};
    use std::option::{Self, Option};
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::balance::{Self, Balance};
    use sui::event;
    use sui::object::{Self, UID, ID};
    use sui::transfer;
    use sui::tx_context::TxContext;
    use contractsitc_onchain_resume::contractsitc_onchain_resume::ITCCertificate;

    // --- Constants ---
    const STATUS_OPEN: u8 = 0;
    const STATUS_IN_PROGRESS: u8 = 1;
    const STATUS_COMPLETED: u8 = 2;
    const STATUS_CANCELLED: u8 = 3;

    // --- Errors ---
    const ENotOpen: u64 = 0;
    const ENotEmployer: u64 = 1;
    const ENotInProgress: u64 = 3;

    // --- Structs ---

    public struct Job has key {
        id: UID,
        title: String,
        reward: Balance<SUI>,
        employer: address,
        student: Option<address>,
        certificate_id: Option<ID>,
        status: u8,
    }

    public struct JobCreatedEvent has copy, drop {
        title: String,
        employer: address,
        reward: u64,
    }

    public struct JobAppliedEvent has copy, drop {
        title: String,
        student: address,
        certificate_id: ID,
    }

    public struct JobCompletedEvent has copy, drop {
        title: String,
        employer: address,
        student: address,
        reward: u64,
    }

    public struct JobCancelledEvent has copy, drop {
        title: String,
        employer: address,
        reward: u64,
    }

    // --- Functions ---

    /// Create a new job with a SUI reward.
    /// The reward is held in the Job object's balance (escrow).
    entry fun create_job(
        title: vector<u8>,
        reward_coin: Coin<SUI>,
        ctx: &mut TxContext
    ) {
        let reward_amount = coin::value(&reward_coin);
        let job = Job {
            id: object::new(ctx),
            title: string::utf8(title),
            reward: coin::into_balance(reward_coin),
            employer: ctx.sender(),
            student: option::none(),
            certificate_id: option::none(),
            status: STATUS_OPEN,
        };
        event::emit(JobCreatedEvent {
            title: string::utf8(title),
            employer: job.employer,
            reward: reward_amount,
        });
        transfer::share_object(job);
    }

    /// Apply for a job. Student must provide a reference to their ITCCertificate.
    entry fun apply_for_job(
        job: &mut Job,
        certificate: &ITCCertificate,
        ctx: &mut TxContext
    ) {
        assert!(job.status == STATUS_OPEN, ENotOpen);
        
        job.student = option::some(ctx.sender());
        job.certificate_id = option::some(object::id(certificate));
        job.status = STATUS_IN_PROGRESS;

        event::emit(JobAppliedEvent {
            title: job.title,
            student: ctx.sender(),
            certificate_id: object::id(certificate),
        });
    }

    /// Complete the job and release funds to the student.
    /// Only the employer can call this.
    entry fun complete_job(
        job: &mut Job,
        ctx: &mut TxContext
    ) {
        assert!(job.employer == ctx.sender(), ENotEmployer);
        assert!(job.status == STATUS_IN_PROGRESS, ENotInProgress);

        job.status = STATUS_COMPLETED;
        
        let student_address = *option::borrow(&job.student);
        let reward_value = balance::value(&job.reward);
        let reward_coin = coin::from_balance(balance::withdraw_all(&mut job.reward), ctx);
        
        event::emit(JobCompletedEvent {
            title: job.title,
            employer: job.employer,
            student: student_address,
            reward: reward_value,
        });

        transfer::public_transfer(reward_coin, student_address);
    }

    /// Cancel a job and refund the reward to the employer.
    /// Only the employer can call this, and the job must still be OPEN (no applicant).
    entry fun cancel_job(
        job: &mut Job,
        ctx: &mut TxContext
    ) {
        assert!(job.employer == ctx.sender(), ENotEmployer);
        assert!(job.status == STATUS_OPEN, ENotOpen);

        let reward_value = balance::value(&job.reward);
        let reward_coin = coin::from_balance(balance::withdraw_all(&mut job.reward), ctx);

        job.status = STATUS_CANCELLED;

        event::emit(JobCancelledEvent {
            title: job.title,
            employer: job.employer,
            reward: reward_value,
        });

        transfer::public_transfer(reward_coin, ctx.sender());
    }

    // --- Getters ---

    public fun get_title(job: &Job): &String {
        &job.title
    }

    public fun get_reward_value(job: &Job): u64 {
        balance::value(&job.reward)
    }

    public fun get_employer(job: &Job): address {
        job.employer
    }

    public fun get_student(job: &Job): Option<address> {
        job.student
    }

    public fun get_status(job: &Job): u8 {
        job.status
    }

    public fun get_certificate_id(job: &Job): Option<ID> {
        job.certificate_id
    }
}
